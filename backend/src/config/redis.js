// @ts-check
const Redis = require("ioredis").default || require("ioredis");
const { logEvent } = require("../utils/logger");

/** @type {import("ioredis").Redis | null} */
let client = null;

/**
 * Lazily return a configured ioredis client when REDIS_URL is set, or null for in-memory fallback.
 * @returns {import("ioredis").Redis | null}
 */
const getRedisClient = () => {
  const url = process.env.REDIS_URL ? process.env.REDIS_URL.trim() : "";
  if (!url) return null;

  if (!client) {
    client = new Redis(url, {
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
    });
    client.on("error", (err) => {
      logEvent("warn", "redis.error", { error: err.message });
    });
  }

  return client;
};

/**
 * Gracefully close the shared Redis connection if open.
 */
const closeRedisClient = async () => {
  if (client) {
    const active = client;
    client = null;
    await active.quit().catch(() => active.disconnect());
  }
};

module.exports = { getRedisClient, closeRedisClient };
