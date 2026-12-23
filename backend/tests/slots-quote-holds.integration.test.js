// @ts-check
const request = require("supertest");
const app = require("../src/app");
const Booking = require("../src/models/Booking");
const { slotHoldService } = require("../src/services/slotHoldService");
const { slotStreamService } = require("../src/services/slotStreamService");
const { getTodayDateVN, addDaysVN } = require("../src/utils/timeHelper");
const {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
  signTestToken,
  seedCourtFixture,
} = require("./setup");

describe("Slots, Quote & Slot Hold endpoints (Task 5)", () => {
  const tomorrow = addDaysVN(getTodayDateVN(), 1);
  const pastDate = addDaysVN(getTodayDateVN(), -1);
  const tooFarDate = addDaysVN(getTodayDateVN(), 31);

  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    delete process.env.SLOT_HOLD_ENABLED;
    slotHoldService.clearMemory();
    await clearTestDB();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  describe("GET /api/courts/:courtId/slots", () => {
    it("returns 422 on invalid courtId or invalid calendar date like 2026-02-30", async () => {
      const resBadId = await request(app)
        .get("/api/courts/not-an-id/slots")
        .query({ date: tomorrow });
      expect(resBadId.status).toBe(422);
      expect(resBadId.body.success).toBe(false);
      expect(Array.isArray(resBadId.body.errors)).toBe(true);

      const fixture = await seedCourtFixture();
      const resBadDate = await request(app)
        .get(`/api/courts/${fixture.court._id}/slots`)
        .query({ date: "2026-02-30" });
      expect(resBadDate.status).toBe(422);
      expect(resBadDate.body.errors[0].field).toBe("date");
    });

    it("returns 404 for inactive or non-existent court", async () => {
      const fixture = await seedCourtFixture({ court: { isActive: false } });
      const res = await request(app)
        .get(`/api/courts/${fixture.court._id}/slots`)
        .query({ date: tomorrow });
      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });

    it("returns available, booked (PENDING/CONFIRMED/COMPLETED), held (with heldByMe), and past slots", async () => {
      const fixture = await seedCourtFixture();
      const otherToken = signTestToken({
        id: "66f100000000000000000099",
        email: "other@ptit.edu.vn",
        role: "USER",
      });

      // Seed bookings: PENDING (06:00-07:00), COMPLETED (08:00-09:00), CANCELLED (10:00-11:00)
      await Booking.create([
        {
          userId: fixture.user._id,
          courtId: fixture.court._id,
          facilityId: fixture.facility._id,
          customerName: "An",
          customerPhone: "0912345678",
          date: tomorrow,
          startTime: "06:00",
          endTime: "07:00",
          durationHours: 1,
          courtPrice: 80000,
          discountAmount: 0,
          totalPrice: 80000,
          status: "PENDING",
        },
        {
          userId: fixture.user._id,
          courtId: fixture.court._id,
          facilityId: fixture.facility._id,
          customerName: "An",
          customerPhone: "0912345678",
          date: tomorrow,
          startTime: "08:00",
          endTime: "09:00",
          durationHours: 1,
          courtPrice: 80000,
          discountAmount: 0,
          totalPrice: 80000,
          status: "COMPLETED",
        },
        {
          userId: fixture.user._id,
          courtId: fixture.court._id,
          facilityId: fixture.facility._id,
          customerName: "An",
          customerPhone: "0912345678",
          date: tomorrow,
          startTime: "10:00",
          endTime: "11:00",
          durationHours: 1,
          courtPrice: 80000,
          discountAmount: 0,
          totalPrice: 80000,
          status: "CANCELLED",
        },
      ]);

      // Hold 17:00-19:00 as fixture.user
      const holdRes = await request(app)
        .post("/api/bookings/holds")
        .set("Authorization", `Bearer ${fixture.userToken}`)
        .send({
          courtId: fixture.court._id.toString(),
          date: tomorrow,
          startTime: "17:00",
          endTime: "19:00",
        });
      expect(holdRes.status).toBe(201);

      // Fetch as holder -> heldByMe: true
      const holderView = await request(app)
        .get(`/api/courts/${fixture.court._id}/slots`)
        .set("Authorization", `Bearer ${fixture.userToken}`)
        .query({ date: tomorrow });
      expect(holderView.status).toBe(200);
      expect(holderView.body.data.courtStatus).toBe("ACTIVE");
      expect(holderView.body.data.holdEnabled).toBe(true);
      expect(holderView.body.data.slots).toHaveLength(18); // 05:00..23:00

      /** @param {any[]} slots @param {string} hour */
      const findSlot = (slots, hour) => slots.find((s) => s.startTime === hour);
      expect(findSlot(holderView.body.data.slots, "06:00").status).toBe("booked");
      expect(findSlot(holderView.body.data.slots, "08:00").status).toBe("booked");
      expect(findSlot(holderView.body.data.slots, "10:00").status).toBe("available");
      expect(findSlot(holderView.body.data.slots, "17:00")).toMatchObject({
        status: "held",
        heldByMe: true,
        isPeak: true,
        price: 120000,
      });

      // Fetch as another user -> heldByMe: false
      const otherView = await request(app)
        .get(`/api/courts/${fixture.court._id}/slots`)
        .set("Authorization", `Bearer ${otherToken}`)
        .query({ date: tomorrow });
      expect(findSlot(otherView.body.data.slots, "17:00")).toMatchObject({
        status: "held",
        heldByMe: false,
      });

      // Past date -> all slots past
      const pastView = await request(app)
        .get(`/api/courts/${fixture.court._id}/slots`)
        .query({ date: pastDate });
      expect(pastView.status).toBe(200);
      expect(pastView.body.data.slots.every((/** @type {any} */ s) => s.status === "past")).toBe(true);
    });

    it("returns 200 with courtStatus MAINTENANCE for maintenance courts", async () => {
      const fixture = await seedCourtFixture({ court: { status: "MAINTENANCE" } });
      const res = await request(app)
        .get(`/api/courts/${fixture.court._id}/slots`)
        .query({ date: tomorrow });
      expect(res.status).toBe(200);
      expect(res.body.data.courtStatus).toBe("MAINTENANCE");
    });
  });

  describe("POST /api/bookings/quote", () => {
    it("computes server-side pricing with peak hours, 10% discount >= 2h, and extras", async () => {
      const fixture = await seedCourtFixture();
      const res = await request(app).post("/api/bookings/quote").send({
        courtId: fixture.court._id.toString(),
        startTime: "16:00",
        endTime: "19:00",
        racketCount: 2,
        shuttlecockTubes: 1,
      });
      expect(res.status).toBe(200);
      // 1 normal (80k) + 2 peak (240k) = 320k; 10% off = 32k; extras = 50k + 220k = 270k; total = 558k
      expect(res.body.data).toEqual({
        durationHours: 3,
        breakdown: { normalHours: 1, peakHours: 2 },
        courtPrice: 320000,
        discountPercent: 10,
        discountAmount: 32000,
        extrasTotal: 270000,
        totalPrice: 558000,
      });
    });

    it("rejects duration > 4 hours or outside facility open/close hours", async () => {
      const fixture = await seedCourtFixture({
        facility: { openTime: "06:00", closeTime: "22:00" },
      });

      const tooLong = await request(app).post("/api/bookings/quote").send({
        courtId: fixture.court._id.toString(),
        startTime: "08:00",
        endTime: "13:00",
      });
      expect(tooLong.status).toBe(400);

      const outsideHours = await request(app).post("/api/bookings/quote").send({
        courtId: fixture.court._id.toString(),
        startTime: "05:00",
        endTime: "07:00",
      });
      expect(outsideHours.status).toBe(400);
    });
  });

  describe("POST /api/bookings/holds & DELETE /api/bookings/holds/:holdId", () => {
    it("requires authentication (401) and enforces maintenance (409), past/advance window (400), and release ownership", async () => {
      const fixture = await seedCourtFixture();
      const unauth = await request(app).post("/api/bookings/holds").send({
        courtId: fixture.court._id.toString(),
        date: tomorrow,
        startTime: "17:00",
        endTime: "19:00",
      });
      expect(unauth.status).toBe(401);

      const pastRes = await request(app)
        .post("/api/bookings/holds")
        .set("Authorization", `Bearer ${fixture.userToken}`)
        .send({
          courtId: fixture.court._id.toString(),
          date: pastDate,
          startTime: "17:00",
          endTime: "18:00",
        });
      expect(pastRes.status).toBe(400);

      const farRes = await request(app)
        .post("/api/bookings/holds")
        .set("Authorization", `Bearer ${fixture.userToken}`)
        .send({
          courtId: fixture.court._id.toString(),
          date: tooFarDate,
          startTime: "17:00",
          endTime: "18:00",
        });
      expect(farRes.status).toBe(400);

      const maintFixture = await seedCourtFixture({ court: { status: "MAINTENANCE" } });
      const maintRes = await request(app)
        .post("/api/bookings/holds")
        .set("Authorization", `Bearer ${maintFixture.userToken}`)
        .send({
          courtId: maintFixture.court._id.toString(),
          date: tomorrow,
          startTime: "17:00",
          endTime: "18:00",
        });
      expect(maintRes.status).toBe(409);

      // Create hold -> other user cannot delete (403) -> owner deletes (200) -> repeat delete (404)
      const created = await request(app)
        .post("/api/bookings/holds")
        .set("Authorization", `Bearer ${fixture.userToken}`)
        .send({
          courtId: fixture.court._id.toString(),
          date: tomorrow,
          startTime: "17:00",
          endTime: "19:00",
        });
      expect(created.status).toBe(201);
      const { holdId } = created.body.data;

      const otherToken = signTestToken({
        id: "66f100000000000000000099",
        email: "other@ptit.edu.vn",
        role: "USER",
      });
      const forbiddenDel = await request(app)
        .delete(`/api/bookings/holds/${holdId}`)
        .set("Authorization", `Bearer ${otherToken}`);
      expect(forbiddenDel.status).toBe(403);

      /** @type {Array<{ courtId: string, date?: string, type: string }>} */
      const emitted = [];
      const unsubscribe = slotStreamService.subscribeCourtSlots(
        fixture.court._id.toString(),
        tomorrow,
        (evt) => emitted.push(evt)
      );
      const ownerDel = await request(app)
        .delete(`/api/bookings/holds/${holdId}`)
        .set("Authorization", `Bearer ${fixture.userToken}`);
      unsubscribe();
      expect(ownerDel.status).toBe(200);
      expect(emitted).toEqual([
        expect.objectContaining({
          courtId: fixture.court._id.toString(),
          date: tomorrow,
          type: "hold.released",
        }),
      ]);

      const missingDel = await request(app)
        .delete(`/api/bookings/holds/${holdId}`)
        .set("Authorization", `Bearer ${fixture.userToken}`);
      expect(missingDel.status).toBe(404);
    });

    it("returns holdEnabled=false on GET /slots and 503 on hold endpoints when SLOT_HOLD_ENABLED=false", async () => {
      process.env.SLOT_HOLD_ENABLED = "false";
      const fixture = await seedCourtFixture();

      const slotsRes = await request(app)
        .get(`/api/courts/${fixture.court._id}/slots`)
        .query({ date: tomorrow });
      expect(slotsRes.status).toBe(200);
      expect(slotsRes.body.data.holdEnabled).toBe(false);

      const holdRes = await request(app)
        .post("/api/bookings/holds")
        .set("Authorization", `Bearer ${fixture.userToken}`)
        .send({
          courtId: fixture.court._id.toString(),
          date: tomorrow,
          startTime: "17:00",
          endTime: "18:00",
        });
      expect(holdRes.status).toBe(503);

      const delRes = await request(app)
        .delete("/api/bookings/holds/some-hold-id")
        .set("Authorization", `Bearer ${fixture.userToken}`);
      expect(delRes.status).toBe(503);
    });

    it("supports zero-gap hold extension with diff-driven SSE, preserves hold on 409 conflict, and emits release on cross-date move", async () => {
      const fixture = await seedCourtFixture();
      const courtId = fixture.court._id.toString();
      const nextDay = addDaysVN(getTodayDateVN(), 2);
      const otherToken = signTestToken({
        id: "66f100000000000000000088",
        email: "other2@ptit.edu.vn",
        role: "USER",
      });

      /** @type {Array<{ courtId: string, date?: string, type: string }>} */
      const eventsTomorrow = [];
      /** @type {Array<{ courtId: string, date?: string, type: string }>} */
      const eventsNextDay = [];
      const unsub1 = slotStreamService.subscribeCourtSlots(courtId, tomorrow, (e) =>
        eventsTomorrow.push(e)
      );
      const unsub2 = slotStreamService.subscribeCourtSlots(courtId, nextDay, (e) =>
        eventsNextDay.push(e)
      );

      try {
        // 1. Initial hold 19:00-20:00 -> hold.created
        const h1 = await request(app)
          .post("/api/bookings/holds")
          .set("Authorization", `Bearer ${fixture.userToken}`)
          .send({ courtId, date: tomorrow, startTime: "19:00", endTime: "20:00" });
        expect(h1.status).toBe(201);
        expect(eventsTomorrow.map((e) => e.type)).toEqual(["hold.created"]);

        // 2. Extend 19:00-20:00 -> 19:00-21:00 -> same holdId & expiresAt, emits single hold.updated (ZERO hold.released!)
        eventsTomorrow.length = 0;
        const h2 = await request(app)
          .post("/api/bookings/holds")
          .set("Authorization", `Bearer ${fixture.userToken}`)
          .send({ courtId, date: tomorrow, startTime: "19:00", endTime: "21:00" });
        expect(h2.status).toBe(201);
        expect(h2.body.data.holdId).toBe(h1.body.data.holdId);
        expect(h2.body.data.expiresAt).toBe(h1.body.data.expiresAt);
        expect(h2.body.data.slots).toEqual(["19:00", "20:00"]);
        expect(eventsTomorrow.map((e) => e.type)).toEqual(["hold.updated"]);

        // 3. Repeat identical hold -> noop, zero SSE events
        eventsTomorrow.length = 0;
        const hNoop = await request(app)
          .post("/api/bookings/holds")
          .set("Authorization", `Bearer ${fixture.userToken}`)
          .send({ courtId, date: tomorrow, startTime: "19:00", endTime: "21:00" });
        expect(hNoop.status).toBe(201);
        expect(hNoop.body.data.holdId).toBe(h1.body.data.holdId);
        expect(eventsTomorrow).toEqual([]);

        // 4. Other user holds 21:00 -> userA trying to extend to 19:00-22:00 gets 409 and keeps 19:00-21:00 intact
        const otherHold = await request(app)
          .post("/api/bookings/holds")
          .set("Authorization", `Bearer ${otherToken}`)
          .send({ courtId, date: tomorrow, startTime: "21:00", endTime: "22:00" });
        expect(otherHold.status).toBe(201);

        const conflictRes = await request(app)
          .post("/api/bookings/holds")
          .set("Authorization", `Bearer ${fixture.userToken}`)
          .send({ courtId, date: tomorrow, startTime: "19:00", endTime: "22:00" });
        expect(conflictRes.status).toBe(409);

        const slotsCheck = await request(app)
          .get(`/api/courts/${courtId}/slots`)
          .set("Authorization", `Bearer ${fixture.userToken}`)
          .query({ date: tomorrow });
        /** @param {string} hour */
        const slotOf = (hour) =>
          slotsCheck.body.data.slots.find((/** @type {any} */ s) => s.startTime === hour);
        expect(slotOf("19:00")).toMatchObject({ status: "held", heldByMe: true });
        expect(slotOf("20:00")).toMatchObject({ status: "held", heldByMe: true });
        expect(slotOf("21:00")).toMatchObject({ status: "held", heldByMe: false });

        // 5. Cross-date move -> emits hold.released on old date + hold.created on new date with fresh holdId
        eventsTomorrow.length = 0;
        eventsNextDay.length = 0;
        const moved = await request(app)
          .post("/api/bookings/holds")
          .set("Authorization", `Bearer ${fixture.userToken}`)
          .send({ courtId, date: nextDay, startTime: "08:00", endTime: "09:00" });
        expect(moved.status).toBe(201);
        expect(moved.body.data.holdId).not.toBe(h1.body.data.holdId);
        expect(eventsTomorrow.map((e) => e.type)).toEqual(["hold.released"]);
        expect(eventsNextDay.map((e) => e.type)).toEqual(["hold.created"]);
      } finally {
        unsub1();
        unsub2();
      }
    });
  });
});
