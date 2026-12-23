// @ts-check
const crypto = require("crypto");
const { logEvent } = require("../utils/logger");

/**
 * @typedef {{
 *   holdId: string,
 *   userId: string,
 *   courtId: string,
 *   date: string,
 *   startTime: string,
 *   endTime: string,
 *   slots: string[],
 *   expiresAt: string,
 *   ttlSeconds: number
 * }} HoldRecord
 *
 * @typedef {{ holdId: string, userId: string, expiresAt: string }} SlotHoldEntry
 *
 * @typedef {"created" | "resized" | "replaced" | "noop"} AcquireHoldAction
 *
 * @typedef {{
 *   ok: true,
 *   hold: HoldRecord,
 *   action: AcquireHoldAction,
 *   evictedHold: HoldRecord | null,
 *   addedSlots: string[],
 *   removedSlots: string[]
 * } | {
 *   ok: false,
 *   reason: "SLOT_HELD",
 *   conflictSlots: string[]
 * }} AcquireHoldResult
 */

const RELEASE_MUTEX_LUA = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0
`;

const ACQUIRE_HOLD_LUA = `
local userKey = KEYS[1]
local newHoldIdKey = KEYS[2]
local userId = ARGV[1]
local newHoldId = ARGV[2]
local ttlMs = tonumber(ARGV[3])
local courtId = ARGV[4]
local date = ARGV[5]
local startTime = ARGV[6]
local endTime = ARGV[7]
local newSlots = cjson.decode(ARGV[8])
local freshExpiresAt = ARGV[9]

local conflicts = {}
local ownedByHour = {}
for i = 1, #newSlots do
  local h = newSlots[i]
  local existing = redis.call("GET", KEYS[2 + i])
  if existing then
    local parsed = cjson.decode(existing)
    if parsed.userId ~= userId then
      table.insert(conflicts, h)
    else
      ownedByHour[h] = parsed
    end
  end
end

if #conflicts > 0 then
  return {0, cjson.encode(conflicts)}
end

local prevHoldId = redis.call("GET", userKey)
local prev = nil
local prevHoldKey = nil
local prevPttl = -2
if prevHoldId then
  prevHoldKey = "hold:id:" .. prevHoldId
  local prevRaw = redis.call("GET", prevHoldKey)
  if prevRaw then
    prev = cjson.decode(prevRaw)
    prevPttl = redis.call("PTTL", prevHoldKey)
  end
end

local newSet = {}
for _, h in ipairs(newSlots) do
  newSet[h] = true
end

local prevSet = {}
local hasOverlap = false
if prev and prevPttl > 0 and prev.courtId == courtId and prev.date == date then
  for _, h in ipairs(prev.slots) do
    prevSet[h] = true
    if newSet[h] then
      hasOverlap = true
    end
  end
end

if hasOverlap then
  local added = {}
  local removed = {}
  for _, h in ipairs(newSlots) do
    if not prevSet[h] then
      table.insert(added, h)
    end
  end
  for _, h in ipairs(prev.slots) do
    if not newSet[h] then
      table.insert(removed, h)
    end
  end

  if #added == 0 and #removed == 0 then
    local missing = false
    for _, h in ipairs(newSlots) do
      local owned = ownedByHour[h]
      if not owned or owned.holdId ~= prevHoldId then
        missing = true
        break
      end
    end
    if not missing then
      return {1, "noop", cjson.encode(prev), "", "[]", "[]"}
    end
  end

  for _, h in ipairs(removed) do
    local oldSlotKey = "hold:slot:" .. prev.courtId .. ":" .. prev.date .. ":" .. h
    local oldSlotRaw = redis.call("GET", oldSlotKey)
    if oldSlotRaw then
      local oldSlot = cjson.decode(oldSlotRaw)
      if oldSlot.holdId == prevHoldId then
        redis.call("DEL", oldSlotKey)
      end
    end
  end

  local preservedSlotJson = cjson.encode({
    holdId = prevHoldId,
    userId = userId,
    expiresAt = prev.expiresAt,
  })
  for i = 1, #newSlots do
    local h = newSlots[i]
    local owned = ownedByHour[h]
    if (not prevSet[h]) or (not owned) or (owned.holdId ~= prevHoldId) then
      redis.call("SET", KEYS[2 + i], preservedSlotJson, "PX", prevPttl)
    end
  end

  local updatedHold = {
    holdId = prevHoldId,
    userId = userId,
    courtId = courtId,
    date = date,
    startTime = startTime,
    endTime = endTime,
    slots = newSlots,
    expiresAt = prev.expiresAt,
    ttlSeconds = math.max(1, math.ceil(prevPttl / 1000)),
  }
  local updatedHoldJson = cjson.encode(updatedHold)
  redis.call("SET", prevHoldKey, updatedHoldJson, "PX", prevPttl)
  redis.call("PEXPIRE", userKey, prevPttl)
  local addedJson = (#added > 0) and cjson.encode(added) or "[]"
  local removedJson = (#removed > 0) and cjson.encode(removed) or "[]"
  return {1, "resized", updatedHoldJson, "", addedJson, removedJson}
end

local evictedJson = ""
if prevHoldId then
  if prev then
    if prevPttl > 0 or prevPttl == -1 then
      evictedJson = cjson.encode(prev)
    end
    for _, h in ipairs(prev.slots) do
      local oldSlotKey = "hold:slot:" .. prev.courtId .. ":" .. prev.date .. ":" .. h
      local oldSlotRaw = redis.call("GET", oldSlotKey)
      if oldSlotRaw then
        local oldSlot = cjson.decode(oldSlotRaw)
        if oldSlot.holdId == prevHoldId then
          redis.call("DEL", oldSlotKey)
        end
      end
    end
    redis.call("DEL", prevHoldKey)
  end
  redis.call("DEL", userKey)
end

local freshSlotJson = cjson.encode({
  holdId = newHoldId,
  userId = userId,
  expiresAt = freshExpiresAt,
})
local freshHold = {
  holdId = newHoldId,
  userId = userId,
  courtId = courtId,
  date = date,
  startTime = startTime,
  endTime = endTime,
  slots = newSlots,
  expiresAt = freshExpiresAt,
  ttlSeconds = math.max(1, math.floor((ttlMs / 1000) + 0.5)),
}
local freshHoldJson = cjson.encode(freshHold)

for i = 1, #newSlots do
  redis.call("SET", KEYS[2 + i], freshSlotJson, "PX", ttlMs)
end
redis.call("SET", newHoldIdKey, freshHoldJson, "PX", ttlMs)
redis.call("SET", userKey, newHoldId, "PX", ttlMs)
local action = (evictedJson ~= "") and "replaced" or "created"
return {1, action, freshHoldJson, evictedJson, cjson.encode(newSlots), "[]"}
`;

const RELEASE_HOLD_BY_ID_LUA = `
local holdIdKey = KEYS[1]
local userId = ARGV[1]
local raw = redis.call("GET", holdIdKey)
if not raw then
  return {"NOT_FOUND"}
end
local hold = cjson.decode(raw)
if hold.userId ~= userId then
  return {"FORBIDDEN"}
end
for _, h in ipairs(hold.slots) do
  local slotKey = "hold:slot:" .. hold.courtId .. ":" .. hold.date .. ":" .. h
  local slotRaw = redis.call("GET", slotKey)
  if slotRaw then
    local slot = cjson.decode(slotRaw)
    if slot.holdId == hold.holdId then
      redis.call("DEL", slotKey)
    end
  end
end
redis.call("DEL", holdIdKey)
local userKey = "hold:user:" .. userId
if redis.call("GET", userKey) == hold.holdId then
  redis.call("DEL", userKey)
end
return {"RELEASED", raw}
`;

/**
 * @param {string} courtId
 * @param {string} date
 * @param {string} hour
 */
const slotKey = (courtId, date, hour) => `hold:slot:${courtId}:${date}:${hour}`;
/** @param {string} holdId */
const holdIdKey = (holdId) => `hold:id:${holdId}`;
/** @param {string} userId */
const userHoldKey = (userId) => `hold:user:${userId}`;

/**
 * Dual-driver (Redis + fail-open in-memory Map) store for short mutexes and 5-minute slot holds.
 *
 * @param {{
 *   redisClient?: import("ioredis").Redis | null,
 *   nowFn?: () => number,
 *   onFallback?: (info: { operation: string, error: string }) => void
 * }} [options]
 */
const createSlotLockStore = (options = {}) => {
  const getNow = options.nowFn || (() => Date.now());
  const redis = options.redisClient || null;
  const onFallback = options.onFallback;

  /** @type {Map<string, { value: string, expiresAt: number }>} */
  const memory = new Map();

  /**
   * @param {string} key
   * @returns {{ value: string, expiresAt: number } | null}
   */
  const memGetEntry = (key) => {
    const entry = memory.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= getNow()) {
      memory.delete(key);
      return null;
    }
    return entry;
  };

  /**
   * @param {string} key
   * @returns {string | null}
   */
  const memGet = (key) => {
    const entry = memGetEntry(key);
    return entry ? entry.value : null;
  };

  /**
   * @param {string} key
   * @param {string} value
   * @param {number} ttlMs
   */
  const memSet = (key, value, ttlMs) => {
    memory.set(key, { value, expiresAt: getNow() + ttlMs });
  };

  /**
   * @template T
   * @param {string} operation
   * @param {(client: import("ioredis").Redis) => Promise<T>} redisOp
   * @param {() => T} memoryOp
   * @returns {Promise<T>}
   */
  const runWithFallback = async (operation, redisOp, memoryOp) => {
    if (!redis) {
      return memoryOp();
    }
    try {
      return await redisOp(redis);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logEvent("warn", "redis.fallback", { operation, error: message });
      if (onFallback) {
        onFallback({ operation, error: message });
      }
      return memoryOp();
    }
  };

  /**
   * @param {string} key
   * @param {number} ttlMs
   * @returns {Promise<string | null>}
   */
  const acquireMutex = async (key, ttlMs) => {
    const token = crypto.randomUUID();
    return runWithFallback(
      "acquireMutex",
      async (client) => {
        const res = await client.set(key, token, "PX", ttlMs, "NX");
        return res === "OK" ? token : null;
      },
      () => {
        if (memGet(key) !== null) return null;
        memSet(key, token, ttlMs);
        return token;
      }
    );
  };

  /**
   * @param {string} key
   * @param {string} token
   * @returns {Promise<boolean>}
   */
  const releaseMutex = async (key, token) =>
    runWithFallback(
      "releaseMutex",
      async (client) => {
        const deleted = await client.eval(RELEASE_MUTEX_LUA, 1, key, token);
        return Number(deleted) === 1;
      },
      () => {
        if (memGet(key) !== token) return false;
        memory.delete(key);
        return true;
      }
    );

  /**
   * @param {string} holdId
   * @param {string} userId
   * @returns {{ status: "RELEASED" | "NOT_FOUND" | "FORBIDDEN", hold?: HoldRecord }}
   */
  const memReleaseHoldById = (holdId, userId) => {
    const raw = memGet(holdIdKey(holdId));
    if (!raw) return { status: "NOT_FOUND" };
    /** @type {HoldRecord} */
    const hold = JSON.parse(raw);
    if (hold.userId !== userId) return { status: "FORBIDDEN" };

    for (const hour of hold.slots) {
      const sKey = slotKey(hold.courtId, hold.date, hour);
      const slotRaw = memGet(sKey);
      if (slotRaw) {
        /** @type {SlotHoldEntry} */
        const slotEntry = JSON.parse(slotRaw);
        if (slotEntry.holdId === hold.holdId) {
          memory.delete(sKey);
        }
      }
    }
    memory.delete(holdIdKey(holdId));
    if (memGet(userHoldKey(userId)) === hold.holdId) {
      memory.delete(userHoldKey(userId));
    }
    return { status: "RELEASED", hold };
  };

  /**
   * Atomically acquire, resize (zero-gap overlapping diff), or replace a user's hold.
   * Overlapping resizes on the same `(courtId, date)` preserve `holdId` and remaining TTL
   * without ever releasing already-held slots.
   *
   * @param {{
   *   holdId: string,
   *   userId: string,
   *   courtId: string,
   *   date: string,
   *   startTime: string,
   *   endTime: string,
   *   slots: string[],
   *   ttlMs: number
   * }} params
   * @returns {Promise<AcquireHoldResult>}
   */
  const acquireHold = async ({
    holdId,
    userId,
    courtId,
    date,
    startTime,
    endTime,
    slots,
    ttlMs,
  }) => {
    const nowMs = getNow();
    const expiresAt = new Date(nowMs + ttlMs).toISOString();
    /** @type {HoldRecord} */
    const holdRecord = {
      holdId,
      userId,
      courtId,
      date,
      startTime,
      endTime,
      slots: [...slots],
      expiresAt,
      ttlSeconds: Math.max(1, Math.round(ttlMs / 1000)),
    };
    /** @type {SlotHoldEntry} */
    const slotEntry = { holdId, userId, expiresAt };
    const holdJson = JSON.stringify(holdRecord);
    const slotJson = JSON.stringify(slotEntry);
    const slotsJson = JSON.stringify(slots);
    const slotKeys = slots.map((h) => slotKey(courtId, date, h));

    return runWithFallback(
      "acquireHold",
      async (client) => {
        const keys = [userHoldKey(userId), holdIdKey(holdId), ...slotKeys];
        const res = /** @type {any[]} */ (
          await client.eval(
            ACQUIRE_HOLD_LUA,
            keys.length,
            ...keys,
            userId,
            holdId,
            String(ttlMs),
            courtId,
            date,
            startTime,
            endTime,
            slotsJson,
            expiresAt
          )
        );
        if (Number(res[0]) !== 1) {
          /** @type {string[]} */
          let conflictSlots = [...slots];
          if (res[1]) {
            try {
              const parsed = JSON.parse(String(res[1]));
              conflictSlots = Array.isArray(parsed) ? parsed.map(String) : [String(res[1])];
            } catch {
              conflictSlots = [String(res[1])];
            }
          }
          return {
            ok: false,
            reason: /** @type {"SLOT_HELD"} */ ("SLOT_HELD"),
            conflictSlots,
          };
        }

        const action = /** @type {AcquireHoldAction} */ (String(res[1] || "created"));
        const hold = res[2] ? /** @type {HoldRecord} */ (JSON.parse(String(res[2]))) : holdRecord;
        const evictedHold = res[3] ? /** @type {HoldRecord} */ (JSON.parse(String(res[3]))) : null;
        const parsedAdded = res[4] ? JSON.parse(String(res[4])) : [];
        const parsedRemoved = res[5] ? JSON.parse(String(res[5])) : [];
        return {
          ok: true,
          hold,
          action,
          evictedHold,
          addedSlots: Array.isArray(parsedAdded) ? parsedAdded : [],
          removedSlots: Array.isArray(parsedRemoved) ? parsedRemoved : [],
        };
      },
      () => {
        /** @type {string[]} */
        const conflictSlots = [];
        /** @type {Record<string, SlotHoldEntry>} */
        const ownedByHour = {};
        for (const hour of slots) {
          const raw = memGet(slotKey(courtId, date, hour));
          if (raw) {
            /** @type {SlotHoldEntry} */
            const existing = JSON.parse(raw);
            if (existing.userId !== userId) {
              conflictSlots.push(hour);
            } else {
              ownedByHour[hour] = existing;
            }
          }
        }
        if (conflictSlots.length > 0) {
          return {
            ok: false,
            reason: /** @type {"SLOT_HELD"} */ ("SLOT_HELD"),
            conflictSlots,
          };
        }

        const prevHoldId = memGet(userHoldKey(userId));
        const prevEntry = prevHoldId ? memGetEntry(holdIdKey(prevHoldId)) : null;
        const prevPttl = prevEntry ? prevEntry.expiresAt - getNow() : 0;
        /** @type {HoldRecord | null} */
        const prev = prevEntry && prevPttl > 0 ? JSON.parse(prevEntry.value) : null;

        const newSet = new Set(slots);
        const prevSet = new Set(prev?.slots || []);
        const hasOverlap = Boolean(
          prev &&
            prev.courtId === courtId &&
            prev.date === date &&
            prev.slots.some((h) => newSet.has(h))
        );

        if (hasOverlap && prev && prevHoldId) {
          const addedSlots = slots.filter((h) => !prevSet.has(h));
          const removedSlots = prev.slots.filter((h) => !newSet.has(h));

          if (addedSlots.length === 0 && removedSlots.length === 0) {
            const missing = slots.some(
              (h) => !ownedByHour[h] || ownedByHour[h].holdId !== prevHoldId
            );
            if (!missing) {
              return {
                ok: true,
                hold: prev,
                action: /** @type {const} */ ("noop"),
                evictedHold: null,
                addedSlots: [],
                removedSlots: [],
              };
            }
          }

          for (const hour of removedSlots) {
            const sKey = slotKey(prev.courtId, prev.date, hour);
            const oldRaw = memGet(sKey);
            if (oldRaw) {
              /** @type {SlotHoldEntry} */
              const oldSlot = JSON.parse(oldRaw);
              if (oldSlot.holdId === prevHoldId) {
                memory.delete(sKey);
              }
            }
          }

          const preservedSlotJson = JSON.stringify({
            holdId: prevHoldId,
            userId,
            expiresAt: prev.expiresAt,
          });
          for (const hour of slots) {
            const owned = ownedByHour[hour];
            if (!prevSet.has(hour) || !owned || owned.holdId !== prevHoldId) {
              memSet(slotKey(courtId, date, hour), preservedSlotJson, prevPttl);
            }
          }

          /** @type {HoldRecord} */
          const updatedHold = {
            holdId: prevHoldId,
            userId,
            courtId,
            date,
            startTime,
            endTime,
            slots: [...slots],
            expiresAt: prev.expiresAt,
            ttlSeconds: Math.max(1, Math.ceil(prevPttl / 1000)),
          };
          memSet(holdIdKey(prevHoldId), JSON.stringify(updatedHold), prevPttl);
          memSet(userHoldKey(userId), prevHoldId, prevPttl);
          return {
            ok: true,
            hold: updatedHold,
            action: /** @type {const} */ ("resized"),
            evictedHold: null,
            addedSlots,
            removedSlots,
          };
        }

        /** @type {HoldRecord | null} */
        let evictedHold = null;
        if (prevHoldId) {
          const released = memReleaseHoldById(prevHoldId, userId);
          if (released.status === "RELEASED" && released.hold) {
            evictedHold = released.hold;
          } else {
            memory.delete(userHoldKey(userId));
          }
        }

        for (const hour of slots) {
          memSet(slotKey(courtId, date, hour), slotJson, ttlMs);
        }
        memSet(holdIdKey(holdId), holdJson, ttlMs);
        memSet(userHoldKey(userId), holdId, ttlMs);
        return {
          ok: true,
          hold: holdRecord,
          action: /** @type {AcquireHoldAction} */ (evictedHold ? "replaced" : "created"),
          evictedHold,
          addedSlots: [...slots],
          removedSlots: [],
        };
      }
    );
  };

  /**
   * @param {string} holdId
   * @returns {Promise<HoldRecord | null>}
   */
  const getHoldById = async (holdId) =>
    runWithFallback(
      "getHoldById",
      async (client) => {
        const raw = await client.get(holdIdKey(holdId));
        return raw ? /** @type {HoldRecord} */ (JSON.parse(raw)) : null;
      },
      () => {
        const raw = memGet(holdIdKey(holdId));
        return raw ? /** @type {HoldRecord} */ (JSON.parse(raw)) : null;
      }
    );

  /**
   * @param {string} courtId
   * @param {string} date
   * @param {string[]} hours
   * @returns {Promise<Record<string, SlotHoldEntry>>}
   */
  const getSlotHoldsForCourtDate = async (courtId, date, hours) => {
    if (hours.length === 0) return {};
    const keys = hours.map((h) => slotKey(courtId, date, h));

    return runWithFallback(
      "getSlotHoldsForCourtDate",
      async (client) => {
        const values = await client.mget(...keys);
        /** @type {Record<string, SlotHoldEntry>} */
        const result = {};
        for (let i = 0; i < hours.length; i += 1) {
          if (values[i]) {
            result[hours[i]] = JSON.parse(/** @type {string} */ (values[i]));
          }
        }
        return result;
      },
      () => {
        /** @type {Record<string, SlotHoldEntry>} */
        const result = {};
        for (const hour of hours) {
          const raw = memGet(slotKey(courtId, date, hour));
          if (raw) {
            result[hour] = JSON.parse(raw);
          }
        }
        return result;
      }
    );
  };

  /**
   * @param {string} holdId
   * @param {string} userId
   * @returns {Promise<{ status: "RELEASED" | "NOT_FOUND" | "FORBIDDEN", hold?: HoldRecord }>}
   */
  const releaseHoldById = async (holdId, userId) =>
    runWithFallback(
      "releaseHoldById",
      async (client) => {
        const res = await client.eval(RELEASE_HOLD_BY_ID_LUA, 1, holdIdKey(holdId), userId);
        if (Array.isArray(res)) {
          const status = /** @type {"RELEASED" | "NOT_FOUND" | "FORBIDDEN"} */ (res[0]);
          const hold = res[1] ? /** @type {HoldRecord} */ (JSON.parse(String(res[1]))) : undefined;
          return hold ? { status, hold } : { status };
        }
        return { status: /** @type {"RELEASED" | "NOT_FOUND" | "FORBIDDEN"} */ (res) };
      },
      () => memReleaseHoldById(holdId, userId)
    );

  /**
   * Release the user's active hold if it satisfies `predicate`.
   * @param {string} userId
   * @param {(hold: HoldRecord) => boolean} predicate
   * @returns {Promise<boolean>}
   */
  const releaseUserHoldIfMatches = async (userId, predicate) => {
    const activeHoldId = await runWithFallback(
      "getUserActiveHoldId",
      async (client) => client.get(userHoldKey(userId)),
      () => memGet(userHoldKey(userId))
    );
    if (!activeHoldId) return false;

    const hold = await getHoldById(activeHoldId);
    if (!hold || !predicate(hold)) return false;

    const { status } = await releaseHoldById(activeHoldId, userId);
    return status === "RELEASED";
  };

  const clearMemory = () => {
    memory.clear();
  };

  return {
    acquireMutex,
    releaseMutex,
    acquireHold,
    getHoldById,
    getSlotHoldsForCourtDate,
    releaseHoldById,
    releaseUserHoldIfMatches,
    clearMemory,
  };
};

module.exports = { createSlotLockStore };
