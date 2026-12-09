// @ts-check

/**
 * Emit a structured JSON log line for runtime observability.
 * Suppressed during NODE_ENV=test unless LOG_TESTS=1 or an explicit sink is supplied.
 *
 * @param {"info" | "warn" | "error"} level
 * @param {string} event
 * @param {Record<string, unknown>} [meta]
 * @param {(line: string) => void} [sink]
 */
const logEvent = (level, event, meta = {}, sink) => {
  const payload = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...meta,
  });

  if (sink) {
    sink(payload);
    return;
  }

  if (process.env.NODE_ENV === "test" && process.env.LOG_TESTS !== "1") {
    return;
  }

  if (level === "error") {
    console.error(payload);
  } else if (level === "warn") {
    console.warn(payload);
  } else {
    console.log(payload);
  }
};

module.exports = { logEvent };
