// @ts-check
const { EventEmitter } = require("events");
const { createSlotStreamService } = require("../src/services/slotStreamService");

describe("slotStreamService (SSE realtime slot updates)", () => {
  it("filters events by courtId and optional date, and supports wildcard releases", () => {
    const svc = createSlotStreamService();
    /** @type {any[]} */
    const received = [];
    const unsub = svc.subscribeCourtSlots("court-1", "2026-12-20", (ev) => received.push(ev));

    svc.emitSlotChange({ courtId: "court-2", date: "2026-12-20", type: "hold.created" });
    svc.emitSlotChange({ courtId: "court-1", date: "2026-12-21", type: "hold.created" });
    svc.emitSlotChange({ courtId: "court-1", date: "2026-12-20", type: "booking.created" });
    svc.emitSlotChange({ courtId: "*", type: "hold.released" });

    expect(received.map((e) => e.type)).toEqual(["booking.created", "hold.released"]);

    unsub();
    svc.emitSlotChange({ courtId: "court-1", date: "2026-12-20", type: "booking.cancelled" });
    expect(received).toHaveLength(2);
  });

  it("writes SSE headers, initial connected event, live slot-changed event, and cleans up on close", () => {
    const svc = createSlotStreamService();
    const req = new EventEmitter();
    const res = new EventEmitter();
    /** @type {Record<string, string>} */
    const headers = {};
    /** @type {string[]} */
    const chunks = [];
    /** @type {any} */ (res).setHeader = (k, v) => {
      headers[k] = v;
    };
    /** @type {any} */ (res).write = (chunk) => {
      chunks.push(chunk);
    };

    svc.openCourtSlotStream(req, res, { courtId: "court-A", date: "2026-12-20" });
    expect(headers["Content-Type"]).toContain("text/event-stream");
    expect(chunks[0]).toContain("event: connected");

    svc.emitSlotChange({ courtId: "court-A", date: "2026-12-20", type: "hold.created" });
    expect(chunks[1]).toContain("event: slot-changed");
    expect(chunks[1]).toContain("hold.created");

    req.emit("close");
    svc.emitSlotChange({ courtId: "court-A", date: "2026-12-20", type: "booking.created" });
    expect(chunks).toHaveLength(2);
  });
});
