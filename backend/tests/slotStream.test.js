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
    expect(svc.getActiveConnectionCount()).toBe(0);
  });

  it("caps concurrent SSE connections with 503 and releases slots when closed", () => {
    const svc = createSlotStreamService({ maxConnections: 1 });
    const req1 = new EventEmitter();
    const res1 = new EventEmitter();
    /** @type {any} */ (res1).setHeader = () => {};
    /** @type {any} */ (res1).write = () => {};

    svc.openCourtSlotStream(req1, res1, { courtId: "court-A" });
    expect(svc.getActiveConnectionCount()).toBe(1);

    let rejectedStatus = 0;
    const req2 = new EventEmitter();
    const res2 = new EventEmitter();
    /** @type {any} */ (res2).status = (code) => {
      rejectedStatus = code;
      return { json: () => {} };
    };
    svc.openCourtSlotStream(req2, res2, { courtId: "court-A" });
    expect(rejectedStatus).toBe(503);

    req1.emit("close");
    expect(svc.getActiveConnectionCount()).toBe(0);
  });
});
