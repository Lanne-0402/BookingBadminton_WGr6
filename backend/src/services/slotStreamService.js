// @ts-check
const { EventEmitter } = require("events");

const HEARTBEAT_MS = 25_000;

/**
 * @typedef {{
 *   courtId: string,
 *   date?: string,
 *   type: "hold.created" | "hold.released" | "booking.created" | "booking.cancelled",
 *   ts: number,
 * }} SlotChangeEvent
 */

const createSlotStreamService = () => {
  const emitter = new EventEmitter();
  emitter.setMaxListeners(200);

  /**
   * Publish a slot availability change for a court (or "*" for global hold release).
   * @param {{ courtId: string, date?: string, type: SlotChangeEvent["type"] }} payload
   */
  const emitSlotChange = ({ courtId, date, type }) => {
    /** @type {SlotChangeEvent} */
    const event = { courtId: String(courtId), date, type, ts: Date.now() };
    emitter.emit("slot-changed", event);
  };

  /**
   * Subscribe to slot changes matching a specific courtId (and optional date).
   * @param {string} courtId
   * @param {string | undefined} dateFilter
   * @param {(event: SlotChangeEvent) => void} listener
   */
  const subscribeCourtSlots = (courtId, dateFilter, listener) => {
    const targetCourt = String(courtId);
    /** @param {SlotChangeEvent} event */
    const handler = (event) => {
      if (event.courtId !== "*" && event.courtId !== targetCourt) return;
      if (dateFilter && event.date && event.date !== dateFilter) return;
      listener(event);
    };
    emitter.on("slot-changed", handler);
    return () => {
      emitter.off("slot-changed", handler);
    };
  };

  /**
   * Attach an HTTP Server-Sent Events stream for live slot updates.
   * @param {any} req
   * @param {any} res
   * @param {{ courtId: string, date?: string }} params
   */
  const openCourtSlotStream = (req, res, { courtId, date }) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    if (typeof res.flushHeaders === "function") {
      res.flushHeaders();
    }

    res.write(
      `event: connected\ndata: ${JSON.stringify({ courtId: String(courtId), date: date || null })}\n\n`
    );

    const unsubscribe = subscribeCourtSlots(courtId, date, (event) => {
      res.write(`event: slot-changed\ndata: ${JSON.stringify(event)}\n\n`);
    });

    const heartbeat = setInterval(() => {
      res.write(`: ping ${Date.now()}\n\n`);
    }, HEARTBEAT_MS);
    if (typeof heartbeat.unref === "function") {
      heartbeat.unref();
    }

    let closed = false;
    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      unsubscribe();
    };

    req.on("close", cleanup);
    res.on("close", cleanup);
  };

  return {
    emitSlotChange,
    subscribeCourtSlots,
    openCourtSlotStream,
  };
};

const slotStreamService = createSlotStreamService();

module.exports = {
  createSlotStreamService,
  slotStreamService,
};
