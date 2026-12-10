// @ts-check
const request = require("supertest");
const app = require("../src/app");
const Booking = require("../src/models/Booking");
const Court = require("../src/models/Court");
const { getTodayDateVN, addDaysVN } = require("../src/utils/timeHelper");
const {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
  seedCourtFixture,
} = require("./setup");

describe("Admin Overview Stats API & Swagger Spec (Task 8)", () => {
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
    expect((await request(app).get("/api/stats/overview")).status).toBe(401);
    expect(
      (
        await request(app)
          .get("/api/stats/overview")
          .set("Authorization", `Bearer ${fixture.userToken}`)
      ).status
    ).toBe(403);
  });

  it("handles zero-bookings and all-maintenance zero-denominator courts without NaN/Infinity", async () => {
    const fixture = await seedCourtFixture({ court: { status: "MAINTENANCE" } });

    const res = await request(app)
      .get("/api/stats/overview")
      .set("Authorization", `Bearer ${fixture.adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.totalRevenue).toBe(0);
    expect(res.body.data.totalBookings).toBe(0);
    expect(res.body.data.bookingsByStatus).toEqual({
      PENDING: 0,
      CONFIRMED: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    });
    expect(res.body.data.today.bookedHours).toBe(0);
    expect(res.body.data.today.totalAvailableHours).toBe(0);
    expect(res.body.data.today.occupancyRate).toBe(0);
    expect(Number.isFinite(res.body.data.today.occupancyRate)).toBe(true);
    expect(res.body.data.topCourts).toEqual([]);
    expect(res.body.data.revenueLast7Days).toHaveLength(7);
    expect(res.body.data.revenueLast7Days.every((/** @type {any} */ d) => d.revenue === 0)).toBe(true);
  });

  it("computes revenue (CONFIRMED+COMPLETED), today occupancy (PENDING+CONFIRMED+COMPLETED), 7 zero-filled VN days, and top 5 courts", async () => {
    const today = getTodayDateVN();
    const yesterday = addDaysVN(today, -1);
    const tenDaysAgo = addDaysVN(today, -10);

    const f1 = await seedCourtFixture({
      facility: { openTime: "06:00", closeTime: "16:00" }, // 10 hours/day
      court: { name: "San Top 1", slug: "san-top-1" },
    });

    // Create 5 more active courts on f1 (total 6 active courts -> 60 totalAvailableHours today)
    const extraCourts = await Court.create(
      [2, 3, 4, 5, 6].map((n) => ({
        name: `San Top ${n}`,
        slug: `san-top-${n}`,
        facilityId: f1.facility._id,
        surfaceType: "THAM_PVC",
        pricePerHour: 80000,
        peakPricePerHour: 120000,
        status: "ACTIVE",
        isActive: true,
      }))
    );

    const allCourts = [f1.court, ...extraCourts];

    await Booking.create([
      // Court 1: COMPLETED today (2h, 300k) -> counts in revenue, today occupancy, 7 days, topCourts
      {
        userId: f1.user._id,
        courtId: allCourts[0]._id,
        facilityId: f1.facility._id,
        customerName: "An",
        customerPhone: "0912345678",
        date: today,
        startTime: "06:00",
        endTime: "08:00",
        durationHours: 2,
        courtPrice: 300000,
        discountAmount: 0,
        totalPrice: 300000,
        status: "COMPLETED",
      },
      // Court 1: CONFIRMED yesterday (2h, 250k) -> counts in revenue, 7 days, topCourts
      {
        userId: f1.user._id,
        courtId: allCourts[0]._id,
        facilityId: f1.facility._id,
        customerName: "An",
        customerPhone: "0912345678",
        date: yesterday,
        startTime: "08:00",
        endTime: "10:00",
        durationHours: 2,
        courtPrice: 250000,
        discountAmount: 0,
        totalPrice: 250000,
        status: "CONFIRMED",
      },
      // Court 2: PENDING today (3h, 400k) -> counts in today occupancy ONLY, NOT revenue
      {
        userId: f1.user._id,
        courtId: allCourts[1]._id,
        facilityId: f1.facility._id,
        customerName: "An",
        customerPhone: "0912345678",
        date: today,
        startTime: "09:00",
        endTime: "12:00",
        durationHours: 3,
        courtPrice: 400000,
        discountAmount: 0,
        totalPrice: 400000,
        status: "PENDING",
      },
      // Court 2: COMPLETED 10 days ago (1h, 200k) -> counts in totalRevenue & topCourts, NOT 7 days
      {
        userId: f1.user._id,
        courtId: allCourts[1]._id,
        facilityId: f1.facility._id,
        customerName: "An",
        customerPhone: "0912345678",
        date: tenDaysAgo,
        startTime: "09:00",
        endTime: "10:00",
        durationHours: 1,
        courtPrice: 200000,
        discountAmount: 0,
        totalPrice: 200000,
        status: "COMPLETED",
      },
      // Court 3: CANCELLED today (2h, 999k) -> excluded from revenue AND occupancy
      {
        userId: f1.user._id,
        courtId: allCourts[2]._id,
        facilityId: f1.facility._id,
        customerName: "An",
        customerPhone: "0912345678",
        date: today,
        startTime: "10:00",
        endTime: "12:00",
        durationHours: 2,
        courtPrice: 999000,
        discountAmount: 0,
        totalPrice: 999000,
        status: "CANCELLED",
      },
      // Courts 3,4,5,6 with descending revenues so we test Top 5 truncation
      {
        userId: f1.user._id,
        courtId: allCourts[2]._id,
        facilityId: f1.facility._id,
        customerName: "An",
        customerPhone: "0912345678",
        date: yesterday,
        startTime: "10:00",
        endTime: "11:00",
        durationHours: 1,
        courtPrice: 180000,
        discountAmount: 0,
        totalPrice: 180000,
        status: "CONFIRMED",
      },
      {
        userId: f1.user._id,
        courtId: allCourts[3]._id,
        facilityId: f1.facility._id,
        customerName: "An",
        customerPhone: "0912345678",
        date: yesterday,
        startTime: "10:00",
        endTime: "11:00",
        durationHours: 1,
        courtPrice: 150000,
        discountAmount: 0,
        totalPrice: 150000,
        status: "COMPLETED",
      },
      {
        userId: f1.user._id,
        courtId: allCourts[4]._id,
        facilityId: f1.facility._id,
        customerName: "An",
        customerPhone: "0912345678",
        date: yesterday,
        startTime: "10:00",
        endTime: "11:00",
        durationHours: 1,
        courtPrice: 120000,
        discountAmount: 0,
        totalPrice: 120000,
        status: "COMPLETED",
      },
      {
        userId: f1.user._id,
        courtId: allCourts[5]._id,
        facilityId: f1.facility._id,
        customerName: "An",
        customerPhone: "0912345678",
        date: yesterday,
        startTime: "10:00",
        endTime: "11:00",
        durationHours: 1,
        courtPrice: 50000,
        discountAmount: 0,
        totalPrice: 50000,
        status: "COMPLETED",
      },
    ]);

    const res = await request(app)
      .get("/api/stats/overview")
      .set("Authorization", `Bearer ${f1.adminToken}`);

    expect(res.status).toBe(200);
    const stats = res.body.data;

    // Revenue = 300k + 250k + 200k + 180k + 150k + 120k + 50k = 1,250,000
    expect(stats.totalRevenue).toBe(1250000);
    expect(stats.totalBookings).toBe(9);
    expect(stats.bookingsByStatus).toEqual({
      PENDING: 1,
      CONFIRMED: 2,
      COMPLETED: 5,
      CANCELLED: 1,
    });

    // Today occupancy: (2h COMPLETED + 3h PENDING) = 5h / 60h = 8.33%
    expect(stats.today).toEqual({
      date: today,
      bookedHours: 5,
      totalAvailableHours: 60,
      occupancyRate: 8.33,
    });

    // Last 7 days: 7 entries ending at today; today=300k, yesterday=750k, rest 0
    expect(stats.revenueLast7Days).toHaveLength(7);
    expect(stats.revenueLast7Days[6]).toEqual({ date: today, revenue: 300000, bookingCount: 1 });
    expect(stats.revenueLast7Days[5]).toEqual({
      date: yesterday,
      revenue: 750000,
      bookingCount: 5,
    });
    expect(stats.revenueLast7Days[0].revenue).toBe(0);

    // Top 5 courts (Court 6 with 50k truncated)
    expect(stats.topCourts).toHaveLength(5);
    expect(stats.topCourts[0]).toMatchObject({
      courtName: "San Top 1",
      facilityName: f1.facility.name,
      revenue: 550000,
      bookingCount: 2,
    });
    expect(stats.topCourts.map((/** @type {any} */ c) => c.revenue)).toEqual([
      550000, 200000, 180000, 150000, 120000,
    ]);
  });

  it("exposes all 11 TV3 paths in OpenAPI /api-docs.json", async () => {
    const res = await request(app).get("/api-docs.json");
    expect(res.status).toBe(200);
    const paths = Object.keys(res.body.paths || {});
    const expectedPaths = [
      "/api/courts/{courtId}/slots",
      "/api/bookings/quote",
      "/api/bookings/holds",
      "/api/bookings/holds/{holdId}",
      "/api/bookings",
      "/api/bookings/me",
      "/api/bookings/{id}",
      "/api/bookings/{id}/cancel",
      "/api/admin/bookings",
      "/api/admin/bookings/{id}/status",
      "/api/stats/overview",
    ];
    for (const p of expectedPaths) {
      expect(paths).toContain(p);
    }
  });
});
