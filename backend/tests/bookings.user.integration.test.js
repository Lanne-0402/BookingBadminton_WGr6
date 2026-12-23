// @ts-check
const request = require("supertest");
const mongoose = require("mongoose");
const app = require("../src/app");
const Booking = require("../src/models/Booking");
const { slotHoldService } = require("../src/services/slotHoldService");
const {
  getTodayDateVN,
  addDaysVN,
  parseSlotDateTime,
} = require("../src/utils/timeHelper");
const {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
  signTestToken,
  seedCourtFixture,
} = require("./setup");

describe("User Booking Lifecycle & Concurrency Stress Tests (Task 6)", () => {
  const tomorrow = addDaysVN(getTodayDateVN(), 1);
  const pastDate = addDaysVN(getTodayDateVN(), -1);
  const tooFarDate = addDaysVN(getTodayDateVN(), 31);

  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    vi.useRealTimers();
    delete process.env.SLOT_HOLD_ENABLED;
    slotHoldService.clearMemory();
    await clearTestDB();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  describe("POST /api/bookings", () => {
    it("returns 422 on invalid VN phone, missing customerName, or racketCount > 10", async () => {
      const fixture = await seedCourtFixture();
      const res = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${fixture.userToken}`)
        .send({
          courtId: fixture.court._id.toString(),
          date: tomorrow,
          startTime: "17:00",
          endTime: "19:00",
          customerName: "",
          customerPhone: "12345",
          racketCount: 11,
        });

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
      const fields = res.body.errors.map((/** @type {any} */ e) => e.field);
      expect(fields).toContain("customerPhone");
      expect(fields).toContain("customerName");
      expect(fields).toContain("racketCount");
    });

    it("recomputes price server-side (ignoring client totalPrice), consumes holdId, and returns 201", async () => {
      const fixture = await seedCourtFixture();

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
      const { holdId } = holdRes.body.data;

      const createRes = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${fixture.userToken}`)
        .send({
          courtId: fixture.court._id.toString(),
          date: tomorrow,
          startTime: "17:00",
          endTime: "19:00",
          customerName: "Nguyen Van An",
          customerPhone: "0912345678",
          racketCount: 1,
          shuttlecockTubes: 0,
          totalPrice: 1, // tampered client value — must be ignored
          holdId,
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.success).toBe(true);
      // 2 peak hours (240k) - 10% (24k) + 1 racket (25k) = 241k
      expect(createRes.body.data.courtPrice).toBe(240000);
      expect(createRes.body.data.discountAmount).toBe(24000);
      expect(createRes.body.data.totalPrice).toBe(241000);
      expect(createRes.body.data.slots).toEqual(["17:00", "18:00"]);
      expect(createRes.body.data.bookingCode).toMatch(/^BDM-\d{8}-0001$/);

      // Hold was consumed -> delete returns 404
      const delAfter = await request(app)
        .delete(`/api/bookings/holds/${holdId}`)
        .set("Authorization", `Bearer ${fixture.userToken}`);
      expect(delAfter.status).toBe(404);
    });

    it("rejects mismatched/expired holdId (409), blocks when another user holds slot (409), and allows Swagger direct booking without holdId", async () => {
      const fixture = await seedCourtFixture();
      const otherToken = signTestToken({
        id: new mongoose.Types.ObjectId().toString(),
        email: "other@ptit.edu.vn",
        role: "USER",
      });

      // Other user holds 17:00-19:00
      const holdOther = await request(app)
        .post("/api/bookings/holds")
        .set("Authorization", `Bearer ${otherToken}`)
        .send({
          courtId: fixture.court._id.toString(),
          date: tomorrow,
          startTime: "17:00",
          endTime: "19:00",
        });
      expect(holdOther.status).toBe(201);

      // fixture.user cannot book overlapping 18:00-20:00
      const blocked = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${fixture.userToken}`)
        .send({
          courtId: fixture.court._id.toString(),
          date: tomorrow,
          startTime: "18:00",
          endTime: "20:00",
          customerName: "An",
          customerPhone: "0912345678",
        });
      expect(blocked.status).toBe(409);

      // Invalid holdId -> 409
      const badHold = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${fixture.userToken}`)
        .send({
          courtId: fixture.court._id.toString(),
          date: tomorrow,
          startTime: "08:00",
          endTime: "09:00",
          customerName: "An",
          customerPhone: "0912345678",
          holdId: "expired-or-unknown-hold",
        });
      expect(badHold.status).toBe(409);

      // Direct booking without holdId on free slot 08:00-09:00 -> 201
      const direct = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${fixture.userToken}`)
        .send({
          courtId: fixture.court._id.toString(),
          date: tomorrow,
          startTime: "08:00",
          endTime: "09:00",
          customerName: "An",
          customerPhone: "0912345678",
        });
      expect(direct.status).toBe(201);

      // When SLOT_HOLD_ENABLED=false, direct booking succeeds even without hold layer
      process.env.SLOT_HOLD_ENABLED = "false";
      const flagOff = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${fixture.userToken}`)
        .send({
          courtId: fixture.court._id.toString(),
          date: tomorrow,
          startTime: "10:00",
          endTime: "11:00",
          customerName: "An",
          customerPhone: "0912345678",
        });
      expect(flagOff.status).toBe(201);
    });

    it("rejects maintenance court (409) and past / >4h / >30d bookings (400)", async () => {
      const maintFixture = await seedCourtFixture({ court: { status: "MAINTENANCE" } });
      const maintRes = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${maintFixture.userToken}`)
        .send({
          courtId: maintFixture.court._id.toString(),
          date: tomorrow,
          startTime: "17:00",
          endTime: "18:00",
          customerName: "An",
          customerPhone: "0912345678",
        });
      expect(maintRes.status).toBe(409);

      const fixture = await seedCourtFixture();
      for (const bad of [
        { date: pastDate, startTime: "17:00", endTime: "18:00" },
        { date: tomorrow, startTime: "08:00", endTime: "13:00" },
        { date: tooFarDate, startTime: "08:00", endTime: "09:00" },
      ]) {
        const res = await request(app)
          .post("/api/bookings")
          .set("Authorization", `Bearer ${fixture.userToken}`)
          .send({
            courtId: fixture.court._id.toString(),
            customerName: "An",
            customerPhone: "0912345678",
            ...bad,
          });
        expect(res.status).toBe(400);
      }
    });

    it("concurrency stress test: 10 parallel overlapping requests yield exactly 1x 201 and 9x 409", async () => {
      const fixture = await seedCourtFixture();

      const requests = Array.from({ length: 10 }, (_, idx) => {
        const token = signTestToken({
          id: new mongoose.Types.ObjectId().toString(),
          email: `racer-${idx}@ptit.edu.vn`,
          role: "USER",
        });
        const isEven = idx % 2 === 0;
        return request(app)
          .post("/api/bookings")
          .set("Authorization", `Bearer ${token}`)
          .send({
            courtId: fixture.court._id.toString(),
            date: tomorrow,
            startTime: isEven ? "17:00" : "18:00",
            endTime: isEven ? "19:00" : "20:00",
            customerName: `Racer ${idx}`,
            customerPhone: "0912345678",
          });
      });

      const responses = await Promise.all(requests);
      const statuses = responses.map((r) => r.status);
      const createdCount = statuses.filter((s) => s === 201).length;
      const conflictCount = statuses.filter((s) => s === 409).length;

      expect(createdCount).toBe(1);
      expect(conflictCount).toBe(9);
      expect(await Booking.countDocuments({ courtId: fixture.court._id, date: tomorrow })).toBe(1);
    });
  });

  describe("GET /api/bookings/me & GET /api/bookings/:id", () => {
    it("returns paginated user bookings filtered by status with populated court & facility, and enforces 403 on other user's detail", async () => {
      const fixture = await seedCourtFixture();
      const otherId = new mongoose.Types.ObjectId();
      const otherToken = signTestToken({
        id: otherId.toString(),
        email: "other@ptit.edu.vn",
        role: "USER",
      });

      const [b1] = await Booking.create([
        {
          userId: fixture.user._id,
          courtId: fixture.court._id,
          facilityId: fixture.facility._id,
          customerName: "An",
          customerPhone: "0912345678",
          date: tomorrow,
          startTime: "07:00",
          endTime: "08:00",
          durationHours: 1,
          courtPrice: 80000,
          discountAmount: 0,
          totalPrice: 80000,
          status: "CONFIRMED",
        },
        {
          userId: fixture.user._id,
          courtId: fixture.court._id,
          facilityId: fixture.facility._id,
          customerName: "An",
          customerPhone: "0912345678",
          date: tomorrow,
          startTime: "09:00",
          endTime: "10:00",
          durationHours: 1,
          courtPrice: 80000,
          discountAmount: 0,
          totalPrice: 80000,
          status: "PENDING",
        },
        {
          userId: otherId,
          courtId: fixture.court._id,
          facilityId: fixture.facility._id,
          customerName: "Binh",
          customerPhone: "0987654321",
          date: tomorrow,
          startTime: "11:00",
          endTime: "12:00",
          durationHours: 1,
          courtPrice: 80000,
          discountAmount: 0,
          totalPrice: 80000,
          status: "CONFIRMED",
        },
      ]);

      const meRes = await request(app)
        .get("/api/bookings/me")
        .set("Authorization", `Bearer ${fixture.userToken}`)
        .query({ status: "CONFIRMED", page: 1, limit: 10 });
      expect(meRes.status).toBe(200);
      expect(meRes.body.data).toHaveLength(1);
      expect(meRes.body.pagination).toEqual({ page: 1, limit: 10, total: 1, totalPages: 1 });
      expect(meRes.body.data[0].courtId.name).toBe(fixture.court.name);
      expect(meRes.body.data[0].facilityId.name).toBe(fixture.facility.name);

      // Detail: owner 200, admin 200, other user 403, missing 404
      expect(
        (
          await request(app)
            .get(`/api/bookings/${b1._id}`)
            .set("Authorization", `Bearer ${fixture.userToken}`)
        ).status
      ).toBe(200);
      expect(
        (
          await request(app)
            .get(`/api/bookings/${b1._id}`)
            .set("Authorization", `Bearer ${fixture.adminToken}`)
        ).status
      ).toBe(200);
      expect(
        (
          await request(app)
            .get(`/api/bookings/${b1._id}`)
            .set("Authorization", `Bearer ${otherToken}`)
        ).status
      ).toBe(403);
      expect(
        (
          await request(app)
            .get(`/api/bookings/${new mongoose.Types.ObjectId()}`)
            .set("Authorization", `Bearer ${fixture.userToken}`)
        ).status
      ).toBe(404);
    });
  });

  describe("PATCH /api/bookings/:id/cancel", () => {
    it("enforces exact 2-hour UTC+7 cutoff deterministically, frees slot on cancel, and prevents double-cancel race", async () => {
      const fixture = await seedCourtFixture();
      const targetDate = addDaysVN(getTodayDateVN(), 5);
      const twoHoursBefore = parseSlotDateTime(targetDate, "15:00");

      const booking = await Booking.create({
        userId: fixture.user._id,
        courtId: fixture.court._id,
        facilityId: fixture.facility._id,
        customerName: "An",
        customerPhone: "0912345678",
        date: targetDate,
        startTime: "17:00",
        endTime: "19:00",
        durationHours: 2,
        courtPrice: 240000,
        discountAmount: 24000,
        totalPrice: 216000,
        status: "CONFIRMED",
      });

      vi.useFakeTimers({ toFake: ["Date"] });

      // 1h59m59s before start -> 409 (sign token at fake clock so JWT is valid)
      vi.setSystemTime(twoHoursBefore + 1000);
      const userTokenAtT1 = signTestToken({
        id: fixture.user._id.toString(),
        email: fixture.user.email,
        role: "USER",
      });
      const tooLate = await request(app)
        .patch(`/api/bookings/${booking._id}/cancel`)
        .set("Authorization", `Bearer ${userTokenAtT1}`)
        .send({ cancelReason: "Bận đột xuất" });
      expect(tooLate.status).toBe(409);

      // Non-owner -> 403
      vi.setSystemTime(twoHoursBefore - 1000);
      const userTokenAtT2 = signTestToken({
        id: fixture.user._id.toString(),
        email: fixture.user.email,
        role: "USER",
      });
      const otherToken = signTestToken({
        id: new mongoose.Types.ObjectId().toString(),
        email: "other@ptit.edu.vn",
        role: "USER",
      });
      const forbidden = await request(app)
        .patch(`/api/bookings/${booking._id}/cancel`)
        .set("Authorization", `Bearer ${otherToken}`)
        .send({});
      expect(forbidden.status).toBe(403);

      // 2h00m01s before start -> concurrent double-cancel yields exactly 1x 200 and 1x 409
      const [c1, c2] = await Promise.all([
        request(app)
          .patch(`/api/bookings/${booking._id}/cancel`)
          .set("Authorization", `Bearer ${userTokenAtT2}`)
          .send({ cancelReason: "Đổi lịch" }),
        request(app)
          .patch(`/api/bookings/${booking._id}/cancel`)
          .set("Authorization", `Bearer ${userTokenAtT2}`)
          .send({ cancelReason: "Đổi lịch lần 2" }),
      ]);
      expect([c1.status, c2.status].sort()).toEqual([200, 409]);

      const updated = await Booking.findById(booking._id);
      expect(updated?.status).toBe("CANCELLED");

      // Freed slot can now be rebooked
      vi.useRealTimers();
      const freshOtherToken = signTestToken({
        id: new mongoose.Types.ObjectId().toString(),
        email: "other2@ptit.edu.vn",
        role: "USER",
      });
      const rebook = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${freshOtherToken}`)
        .send({
          courtId: fixture.court._id.toString(),
          date: targetDate,
          startTime: "17:00",
          endTime: "19:00",
          customerName: "Binh",
          customerPhone: "0987654321",
        });
      expect(rebook.status).toBe(201);
    });
  });
});
