// @ts-check
const Booking = require("../src/models/Booking");
const {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
  seedCourtFixture,
} = require("./setup");

/**
 * Helper to build a valid Booking document payload (same shape as seed.js — without passing `slots`).
 * @param {Awaited<ReturnType<typeof seedCourtFixture>>} fixture
 * @param {Record<string, unknown>} [overrides]
 */
const makeBookingPayload = (fixture, overrides = {}) => ({
  userId: fixture.user._id,
  courtId: fixture.court._id,
  facilityId: fixture.facility._id,
  customerName: fixture.user.name,
  customerPhone: fixture.user.phone,
  date: "2026-12-20",
  startTime: "17:00",
  endTime: "19:00",
  durationHours: 2,
  extras: { racketCount: 0, shuttlecockTubes: 0, extrasTotal: 0 },
  courtPrice: 240000,
  discountAmount: 24000,
  totalPrice: 216000,
  status: "PENDING",
  ...overrides,
});

describe("Booking model concurrency & Counter schema (Task 3)", () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it("auto-populates `slots` via pre-validate (seed.js compatible) and generates BDM-YYYYMMDD-0001", async () => {
    const fixture = await seedCourtFixture();
    const booking = await Booking.create(makeBookingPayload(fixture));

    expect(booking.slots).toEqual(["17:00", "18:00"]);
    expect(booking.bookingCode).toBe("BDM-20261220-0001");
  });

  it("generates 10 unique sequential bookingCodes under parallel creates on the same date", async () => {
    const fixture = await seedCourtFixture();
    const hours = ["06:00", "07:00", "08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00"];

    const created = await Promise.all(
      hours.map((startTime, idx) => {
        const endHour = `${String(6 + idx + 1).padStart(2, "0")}:00`;
        return Booking.create(
          makeBookingPayload(fixture, {
            startTime,
            endTime: endHour,
            durationHours: 1,
          })
        );
      })
    );

    const codes = created.map((b) => b.bookingCode).sort();
    expect(codes).toEqual([
      "BDM-20261220-0001",
      "BDM-20261220-0002",
      "BDM-20261220-0003",
      "BDM-20261220-0004",
      "BDM-20261220-0005",
      "BDM-20261220-0006",
      "BDM-20261220-0007",
      "BDM-20261220-0008",
      "BDM-20261220-0009",
      "BDM-20261220-0010",
    ]);
  });

  it("blocks overlapping slots at the MongoDB index layer with E11000", async () => {
    const fixture = await seedCourtFixture();
    await Booking.create(makeBookingPayload(fixture, { startTime: "17:00", endTime: "19:00" }));

    await expect(
      Booking.create(makeBookingPayload(fixture, { startTime: "18:00", endTime: "20:00" }))
    ).rejects.toMatchObject({ code: 11000 });
  });

  it("keeps blocking overlapping slots when existing booking is COMPLETED", async () => {
    const fixture = await seedCourtFixture();
    const existing = await Booking.create(
      makeBookingPayload(fixture, { startTime: "17:00", endTime: "19:00", status: "CONFIRMED" })
    );
    await Booking.findByIdAndUpdate(existing._id, { $set: { status: "COMPLETED" } });

    await expect(
      Booking.create(makeBookingPayload(fixture, { startTime: "18:00", endTime: "19:00", durationHours: 1 }))
    ).rejects.toMatchObject({ code: 11000 });
  });

  it("frees slots for re-booking once the existing booking becomes CANCELLED", async () => {
    const fixture = await seedCourtFixture();
    const existing = await Booking.create(
      makeBookingPayload(fixture, { startTime: "17:00", endTime: "19:00", status: "PENDING" })
    );
    await Booking.findByIdAndUpdate(existing._id, { $set: { status: "CANCELLED" } });

    const rebooked = await Booking.create(
      makeBookingPayload(fixture, { startTime: "17:00", endTime: "19:00", status: "PENDING" })
    );
    expect(rebooked.slots).toEqual(["17:00", "18:00"]);
    expect(rebooked.bookingCode).toBe("BDM-20261220-0002");
  });
});
