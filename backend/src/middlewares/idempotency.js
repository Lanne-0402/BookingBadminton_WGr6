// @ts-check
const crypto = require("crypto");
const { getRedisClient } = require("../config/redis");
const { logEvent } = require("../utils/logger");

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;
const PROCESSING_TTL_MS = 30 * 1000;
const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9._:-]{8,128}$/;

/**
 * @typedef {{
 *   state: "processing" | "completed",
 *   fingerprint: string,
 *   statusCode?: number,
 *   body?: unknown,
 *   expiresAt: number
 * }} IdempotencyRecord
 */

/** @type {Map<string, IdempotencyRecord>} */
const memoryStore = new Map();

const clearIdempotencyStore = () => {
  memoryStore.clear();
};

/** @param {unknown} value @returns {string} */
const stableStringify = (value) => {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const obj = /** @type {Record<string, unknown>} */ (value);
    const keys = Object.keys(obj).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
};

/** @param {import("express").Request} req @returns {string} */
const computeRequestFingerprint = (req) => {
  const payload = `${req.method}:${req.originalUrl}:${stableStringify(req.body || {})}`;
  return crypto.createHash("sha256").update(payload).digest("hex");
};

/**
 * Build Express middleware enforcing RFC-style `Idempotency-Key` replay protection
 * backed by Upstash Redis with fail-open in-memory fallback.
 *
 * @param {string} scope
 * @param {{
 *   ttlMs?: number,
 *   processingTtlMs?: number,
 *   getRedisFn?: typeof getRedisClient,
 *   nowFn?: () => number
 * }} [options]
 */
const createIdempotencyMiddleware = (scope, options = {}) => {
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const processingTtlMs = options.processingTtlMs ?? PROCESSING_TTL_MS;
  const getRedis = options.getRedisFn || getRedisClient;
  const getNow = options.nowFn || (() => Date.now());

  /** @param {string} key */
  const memGet = (key) => {
    const entry = memoryStore.get(key);
    if (!entry) return null;
    if (getNow() >= entry.expiresAt) {
      memoryStore.delete(key);
      return null;
    }
    return entry;
  };

  /** @param {string} key @returns {Promise<IdempotencyRecord | null>} */
  const getRecord = async (key) => {
    const client = getRedis();
    if (client) {
      try {
        const raw = await client.get(key);
        return raw ? /** @type {IdempotencyRecord} */ (JSON.parse(raw)) : null;
      } catch (err) {
        logEvent("warn", "idempotency.redis_fallback", {
          op: "get",
          error: /** @type {Error} */ (err).message,
        });
      }
    }
    return memGet(key);
  };

  /**
   * @param {string} key
   * @param {string} fingerprint
   * @returns {Promise<boolean>}
   */
  const tryAcquireProcessing = async (key, fingerprint) => {
    /** @type {IdempotencyRecord} */
    const record = {
      state: "processing",
      fingerprint,
      expiresAt: getNow() + processingTtlMs,
    };

    const client = getRedis();
    if (client) {
      try {
        const res = await client.set(key, JSON.stringify(record), "PX", processingTtlMs, "NX");
        return res === "OK";
      } catch (err) {
        logEvent("warn", "idempotency.redis_fallback", {
          op: "acquire",
          error: /** @type {Error} */ (err).message,
        });
      }
    }

    if (memGet(key)) return false;
    memoryStore.set(key, record);
    return true;
  };

  /**
   * @param {string} key
   * @param {IdempotencyRecord} record
   * @param {number} recordTtlMs
   */
  const saveRecord = async (key, record, recordTtlMs) => {
    const client = getRedis();
    if (client) {
      try {
        await client.set(key, JSON.stringify(record), "PX", recordTtlMs);
        return;
      } catch (err) {
        logEvent("warn", "idempotency.redis_fallback", {
          op: "save",
          error: /** @type {Error} */ (err).message,
        });
      }
    }
    memoryStore.set(key, record);
  };

  /** @param {string} key */
  const deleteRecord = async (key) => {
    const client = getRedis();
    if (client) {
      try {
        await client.del(key);
        return;
      } catch (err) {
        logEvent("warn", "idempotency.redis_fallback", {
          op: "delete",
          error: /** @type {Error} */ (err).message,
        });
      }
    }
    memoryStore.delete(key);
  };

  /**
   * @param {import("express").Response} res
   * @param {IdempotencyRecord} existing
   * @param {string} fingerprint
   */
  const handleExistingRecord = (res, existing, fingerprint) => {
    if (existing.fingerprint !== fingerprint) {
      return res.status(409).json({
        success: false,
        message: "Idempotency-Key đã được sử dụng cho yêu cầu khác",
      });
    }
    if (existing.state === "processing") {
      return res.status(409).json({
        success: false,
        message: "Yêu cầu cùng Idempotency-Key đang được xử lý, vui lòng thử lại sau giây lát",
      });
    }
    res.set("Idempotency-Replayed", "true");
    return res.status(existing.statusCode || 200).json(existing.body);
  };

  /**
   * @param {import("express").Request & { user?: { id?: string } }} req
   * @param {import("express").Response} res
   * @param {import("express").NextFunction} next
   */
  return async (req, res, next) => {
    const rawHeader = req.get("Idempotency-Key");
    if (rawHeader === undefined) {
      return next();
    }

    const key = rawHeader.trim();
    if (!key || !IDEMPOTENCY_KEY_RE.test(key)) {
      return res.status(400).json({
        success: false,
        message: "Idempotency-Key không hợp lệ (8-128 ký tự: chữ, số, ., _, :, -)",
      });
    }

    const userId = req.user?.id || "anon";
    const storeKey = `idem:${scope}:${userId}:${key}`;
    const fingerprint = computeRequestFingerprint(req);

    try {
      const existing = await getRecord(storeKey);
      if (existing) {
        return handleExistingRecord(res, existing, fingerprint);
      }

      const acquired = await tryAcquireProcessing(storeKey, fingerprint);
      if (!acquired) {
        const latest = await getRecord(storeKey);
        if (latest) {
          return handleExistingRecord(res, latest, fingerprint);
        }
        return res.status(409).json({
          success: false,
          message: "Yêu cầu cùng Idempotency-Key đang được xử lý, vui lòng thử lại sau giây lát",
        });
      }

      const origJson = res.json.bind(res);
      let handled = false;

      res.on("close", () => {
        if (!handled && !res.writableEnded) {
          void deleteRecord(storeKey).catch(() => undefined);
        }
      });

      res.json = /** @type {typeof res.json} */ (
        (body) => {
          handled = true;
          res.json = origJson;

          const statusCode = res.statusCode || 200;
          const persistPromise =
            statusCode >= 200 && statusCode < 300
              ? saveRecord(
                  storeKey,
                  {
                    state: "completed",
                    fingerprint,
                    statusCode,
                    body,
                    expiresAt: getNow() + ttlMs,
                  },
                  ttlMs
                )
              : deleteRecord(storeKey);

          persistPromise
            .catch(() => undefined)
            .finally(() => {
              origJson(body);
            });

          return res;
        }
      );

      return next();
    } catch (err) {
      return next(err);
    }
  };
};

/** @param {string} scope */
const idempotencyMiddleware = (scope) => createIdempotencyMiddleware(scope);

module.exports = {
  createIdempotencyMiddleware,
  idempotencyMiddleware,
  clearIdempotencyStore,
};
