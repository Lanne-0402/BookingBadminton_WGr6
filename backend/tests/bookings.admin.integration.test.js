// @ts-check
const request = require("supertest");
const mongoose = require("mongoose");
const app = require("../src/app");
const Booking = require("../src/models/Booking");
const { getTodayDateVN, addDaysVN } = require("../src/utils/timeHelper");
const {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
  seedCourtFixture,
} = require("./setup");

describe("Admin Booking Management APIs (Task 7)", () => {
  const tomorrow = addDaysVN(getTodayDateVN(), 1);
  const dayAfter = addDaysVN(getTodayDateVN(), 2);

  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it("enforces ADMIN RBAC (401 unauthenticated, 403 USER)", async () => {
    const fixture = await seedCourtFixture();
    expect((await request(app).get("/api/admin/bookings")).status).toBe(401);
    expect(
      (
        await request(app)
          .get("/api/admin/bookings")
          .set("Authorization", `Bearer ${fixture.userToken}`)
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch(`/api/admin/bookings/${new mongoose.Types.ObjectId()}/status`)
          .set("Authorization", `Bearer ${fixture.userToken}`)
          .send({ status: "CONFIRMED" })
      ).status
    ).toBe(403);
  });

  it("filters admin bookings by q, status, date, facilityId and escapes regex metacharacters safely", async () => {
    const f1 = await seedCourtFixture();
    const f2 = await seedCourtFixture();

    const [b1] = await Booking.create([
      {
        userId: f1.user._id,
        courtId: f1.court._id,
        facilityId: f1.facility._id,
        customerName: "Nguyen Van An",
        customerPhone: "0912345678",
        date: tomorrow,
        startTime: "07:00",
        endTime: "08:00",
        durationHours: 1,
        courtPrice: 80000,
        discountAmount: 0,
        totalPrice: 80000,
        status: "PENDING",
      },
      {
        userId: f2.user._id,
        courtId: f2.court._id,
        facilityId: f2.facility._id,
        customerName: "Tran Thi Binh",
        customerPhone: "0987654321",
        date: dayAfter,
        startTime: "18:00",
        endTime: "20:00",
        durationHours: 2,
        courtPrice: 240000,
        discountAmount: 24000,
        totalPrice: 216000,
        status: "CONFIRMED",
      },
    ]);

    // Filter by bookingCode q
    const byCode = await request(app)
      .get("/api/admin/bookings")
      .set("Authorization", `Bearer ${f1.adminToken}`)
      .query({ q: b1.bookingCode });
    expect(byCode.status).toBe(200);
    expect(byCode.body.data).toHaveLength(1);
    expect(byCode.body.data[0].bookingCode).toBe(b1.bookingCode);

    // Filter by status + date + facilityId
    const filtered = await request(app)
      .get("/api/admin/bookings")
      .set("Authorization", `Bearer ${f1.adminToken}`)
      .query({
        status: "CONFIRMED",
        date: dayAfter,
        facilityId: f2.facility._id.toString(),
      });
    expect(filtered.status).toBe(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].customerName).toBe("Tran Thi Binh");

    // Regex metacharacters in q must NOT crash with 500
    const regexAttack = await request(app)
      .get("/api/admin/bookings")
      .set("Authorization", `Bearer ${f1.adminToken}`)
      .query({ q: "(BDM)+.*[" });
    expect(regexAttack.status).toBe(200);
    expect(regexAttack.body.data).toEqual([]);
  });

  it("enforces strict state machine transitions, keeps COMPLETED slots blocked, and handles User-cancel vs Admin-confirm race", async () => {
    const fixture = await seedCourtFixture();
    const booking = await Booking.create({
      userId: fixture.user._id,
      courtId: fixture.court._id,
      facilityId: fixture.facility._id,
      customerName: "An",
      customerPhone: "0912345678",
      date: tomorrow,
      startTime: "17:00",
      endTime: "19:00",
      durationHours: 2,
      courtPrice: 240000,
      discountAmount: 24000,
      totalPrice: 216000,
      status: "PENDING",
    });

    // PENDING -> COMPLETED forbidden (409)
    const skipConfirm = await request(app)
      .patch(`/api/admin/bookings/${booking._id}/status`)
      .set("Authorization", `Bearer ${fixture.adminToken}`)
      .send({ status: "COMPLETED" });
    expect(skipConfirm.status).toBe(409);

    // PENDING -> CONFIRMED (200) -> COMPLETED (200)
    const confirmed = await request(app)
      .patch(`/api/admin/bookings/${booking._id}/status`)
      .set("Authorization", `Bearer ${fixture.adminToken}`)
      .send({ status: "CONFIRMED" });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.status).toBe("CONFIRMED");

    const completed = await request(app)
      .patch(`/api/admin/bookings/${booking._id}/status`)
      .set("Authorization", `Bearer ${fixture.adminToken}`)
      .send({ status: "COMPLETED" });
    expect(completed.status).toBe(200);
    expect(completed.body.data.status).toBe("COMPLETED");

    // Terminal COMPLETED -> CANCELLED forbidden (409)
    const afterTerminal = await request(app)
      .patch(`/api/admin/bookings/${booking._id}/status`)
      .set("Authorization", `Bearer ${fixture.adminToken}`)
      .send({ status: "CANCELLED", cancelReason: "Try reopen" });
    expect(afterTerminal.status).toBe(409);

    // Overlapping POST /api/bookings on COMPLETED slot still rejected (409)
    const overlapCompleted = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${fixture.userToken}`)
      .send({
        courtId: fixture.court._id.toString(),
        date: tomorrow,
        startTime: "18:00",
        endTime: "19:00",
        customerName: "An",
        customerPhone: "0912345678",
      });
    expect(overlapCompleted.status).toBe(409);

    // Concurrent race: User cancels PENDING booking at the same moment Admin confirms it
    const raceBooking = await Booking.create({
      userId: fixture.user._id,
      courtId: fixture.court._id,
      facilityId: fixture.facility._id,
      customerName: "An",
      customerPhone: "0912345678",
      date: dayAfter,
      startTime: "17:00",
      endTime: "18:00",
      durationHours: 1,
      courtPrice: 120000,
      discountAmount: 0,
      totalPrice: 120000,
      status: "PENDING",
    });

    const [userCancel, adminConfirm] = await Promise.all([
      request(app)
        .patch(`/api/bookings/${raceBooking._id}/cancel`)
        .set("Authorization", `Bearer ${fixture.userToken}`)
        .send({ cancelReason: "User đổi ý" }),
      request(app)
        .patch(`/api/admin/bookings/${raceBooking._id}/status`)
        .set("Authorization", `Bearer ${fixture.adminToken}`)
        .send({ status: "CONFIRMED" }),
    ]);

    const finalDoc = await Booking.findById(raceBooking._id);
    // Either User cancelled first (200) and Admin got 409, OR Admin confirmed first (200) and then User cancelled CONFIRMED (200 -> CANCELLED)
    if (userCancel.status === 200 && adminConfirm.status === 409) {
      expect(finalDoc?.status).toBe("CANCELLED");
    } else {
      expect(adminConfirm.status).toBe(200);
      expect(userCancel.status).toBe(200);
      expect(finalDoc?.status).toBe("CANCELLED");
    }

    // Direct 2-admin simultaneous race on PENDING -> CONFIRMED vs PENDING -> CANCELLED: strictly 1x 200 and 1x 409
    const twoAdminBooking = await Booking.create({
      userId: fixture.user._id,
      courtId: fixture.court._id,
      facilityId: fixture.facility._id,
      customerName: "An",
      customerPhone: "0912345678",
      date: dayAfter,
      startTime: "19:00",
      endTime: "20:00",
      durationHours: 1,
      courtPrice: 120000,
      discountAmount: 0,
      totalPrice: 120000,
      status: "PENDING",
    });
    const [a1, a2] = await Promise.all([
      request(app)
        .patch(`/api/admin/bookings/${twoAdminBooking._id}/status`)
        .set("Authorization", `Bearer ${fixture.adminToken}`)
        .send({ status: "CONFIRMED" }),
      request(app)
        .patch(`/api/admin/bookings/${twoAdminBooking._id}/status`)
        .set("Authorization", `Bearer ${fixture.adminToken}`)
        .send({ status: "CONFIRMED" }),
    ]);
    expect([a1.status, a2.status].sort()).toEqual([200, 409]);
  });
});
