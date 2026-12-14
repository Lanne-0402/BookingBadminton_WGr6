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
 */

const RELEASE_MUTEX_LUA = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0
`;

const ACQUIRE_HOLD_LUA = `
local userKey = KEYS[1]
local holdIdKey = KEYS[2]
local userId = ARGV[1]
local holdId = ARGV[2]
local ttlMs = tonumber(ARGV[3])
local holdJson = ARGV[4]
local slotJson = ARGV[5]

for i = 3, #KEYS do
  local existing = redis.call("GET", KEYS[i])
  if existing then
    local parsed = cjson.decode(existing)
    if parsed.userId ~= userId then
      return {0, KEYS[i]}
    end
  end
end

local prevHoldId = redis.call("GET", userKey)
if prevHoldId then
  local prevHoldKey = "hold:id:" .. prevHoldId
  local prevRaw = redis.call("GET", prevHoldKey)
  if prevRaw then
    local prev = cjson.decode(prevRaw)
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

for i = 3, #KEYS do
  redis.call("SET", KEYS[i], slotJson, "PX", ttlMs)
end
redis.call("SET", holdIdKey, holdJson, "PX", ttlMs)
redis.call("SET", userKey, holdId, "PX", ttlMs)
return {1}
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
   * @returns {string | null}
   */
  const memGet = (key) => {
    const entry = memory.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= getNow()) {
      memory.delete(key);
      return null;
    }
    return entry.value;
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
   * @returns {Promise<{ ok: true, hold: HoldRecord } | { ok: false, reason: "SLOT_HELD", conflictSlots: string[] }>}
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
    const expiresAt = new Date(getNow() + ttlMs).toISOString();
    /** @type {HoldRecord} */
    const holdRecord = {
      holdId,
      userId,
      courtId,
      date,
      startTime,
      endTime,
      slots,
      expiresAt,
      ttlSeconds: Math.round(ttlMs / 1000),
    };
    /** @type {SlotHoldEntry} */
    const slotEntry = { holdId, userId, expiresAt };
    const holdJson = JSON.stringify(holdRecord);
    const slotJson = JSON.stringify(slotEntry);
    const slotKeys = slots.map((h) => slotKey(courtId, date, h));

    return runWithFallback(
      "acquireHold",
      async (client) => {
        const keys = [userHoldKey(userId), holdIdKey(holdId), ...slotKeys];
        const res = /** @type {[number, string?]} */ (
          await client.eval(
            ACQUIRE_HOLD_LUA,
            keys.length,
            ...keys,
            userId,
            holdId,
            String(ttlMs),
            holdJson,
            slotJson
          )
        );
        if (Number(res[0]) !== 1) {
          return {
            ok: false,
            reason: /** @type {"SLOT_HELD"} */ ("SLOT_HELD"),
            conflictSlots: res[1] ? [res[1]] : slots,
          };
        }
        return { ok: true, hold: holdRecord };
      },
      () => {
        /** @type {string[]} */
        const conflictSlots = [];
        for (const hour of slots) {
          const raw = memGet(slotKey(courtId, date, hour));
          if (raw) {
            /** @type {SlotHoldEntry} */
            const existing = JSON.parse(raw);
            if (existing.userId !== userId) {
              conflictSlots.push(hour);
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
        if (prevHoldId) {
          memReleaseHoldById(prevHoldId, userId);
        }

        for (const hour of slots) {
          memSet(slotKey(courtId, date, hour), slotJson, ttlMs);
        }
        memSet(holdIdKey(holdId), holdJson, ttlMs);
        memSet(userHoldKey(userId), holdId, ttlMs);
        return { ok: true, hold: holdRecord };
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
