// @ts-check
const fc = require("fast-check");
const {
  VN_OFFSET_MS,
  MAX_BOOKING_HOURS,
  MAX_ADVANCE_DAYS,
  CANCEL_CUTOFF_MS,
  isValidCalendarDate,
  isValidHourTime,
  parseSlotDateTime,
  getTodayDateVN,
  addDaysVN,
  getLastNDaysVN,
  isPastSlot,
  isWithinAdvanceWindow,
  canCancelBooking,
} = require("../src/utils/timeHelper");
const {
  RACKET_PRICE,
  SHUTTLECOCK_TUBE_PRICE,
  isPeakHour,
  expandSlots,
  calculateBookingQuote,
} = require("../src/utils/priceHelper");
const {
  BOOKING_STATUSES,
  ACTIVE_SLOT_STATUSES,
  REVENUE_STATUSES,
  canTransition,
  validFromStatusesFor,
  isTerminalStatus,
} = require("../src/utils/bookingStateMachine");

/** @param {number} hour */
const fmtHour = (hour) => `${String(hour).padStart(2, "0")}:00`;

describe("timeHelper (UTC+7 domain time rules)", () => {
  it("exports locked constants", () => {
    expect(VN_OFFSET_MS).toBe(7 * 60 * 60 * 1000);
    expect(MAX_BOOKING_HOURS).toBe(4);
    expect(MAX_ADVANCE_DAYS).toBe(30);
    expect(CANCEL_CUTOFF_MS).toBe(2 * 60 * 60 * 1000);
  });

  it("validates real calendar dates and rejects rollover dates like 2026-02-30", () => {
    expect(isValidCalendarDate("2026-12-08")).toBe(true);
    expect(isValidCalendarDate("2024-02-29")).toBe(true);
    expect(isValidCalendarDate("2026-02-29")).toBe(false);
    expect(isValidCalendarDate("2026-02-30")).toBe(false);
    expect(isValidCalendarDate("2026-04-31")).toBe(false);
    expect(isValidCalendarDate("2026-13-01")).toBe(false);
    expect(isValidCalendarDate("2026-00-10")).toBe(false);
    expect(isValidCalendarDate("26-12-08")).toBe(false);
    expect(isValidCalendarDate("x2026-12-08")).toBe(false);
    expect(isValidCalendarDate("2026-12-08x")).toBe(false);
    expect(isValidCalendarDate("")).toBe(false);
  });

  it("validates HH:00 hour strings with optional allow24", () => {
    expect(isValidHourTime("00:00")).toBe(true);
    expect(isValidHourTime("05:00")).toBe(true);
    expect(isValidHourTime("23:00")).toBe(true);
    expect(isValidHourTime("24:00")).toBe(false);
    expect(isValidHourTime("24:00", { allow24: true })).toBe(true);
    expect(isValidHourTime("25:00", { allow24: true })).toBe(false);
    expect(isValidHourTime("05:30")).toBe(false);
    expect(isValidHourTime("5:00")).toBe(false);
    expect(isValidHourTime("117:00")).toBe(false);
    expect(isValidHourTime("17:00x")).toBe(false);
    expect(isValidHourTime("-1:00")).toBe(false);
  });

  it("parses slot date/time strictly in UTC+7 and handles VN midnight rollover", () => {
    expect(parseSlotDateTime("2026-12-10", "17:00")).toBe(
      Date.parse("2026-12-10T17:00:00+07:00")
    );
    // 23:30 VN = 16:30 UTC (still 2026-12-08 in VN)
    expect(getTodayDateVN(Date.parse("2026-12-08T16:30:00.000Z"))).toBe("2026-12-08");
    // 23:59:59.999 VN = 16:59:59.999 UTC
    expect(getTodayDateVN(Date.parse("2026-12-08T16:59:59.999Z"))).toBe("2026-12-08");
    // 00:00:00 VN = 17:00:00 UTC (rolled over to 2026-12-09 in VN)
    expect(getTodayDateVN(Date.parse("2026-12-08T17:00:00.000Z"))).toBe("2026-12-09");
  });

  it("adds calendar days accurately across month and year boundaries", () => {
    expect(addDaysVN("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDaysVN("2026-01-01", -1)).toBe("2025-12-31");
    expect(addDaysVN("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDaysVN("2026-02-28", 1)).toBe("2026-03-01");
  });

  it("builds consecutive ascending VN date ranges ending at today", () => {
    const nowMs = Date.parse("2026-12-08T16:30:00.000Z"); // 23:30 VN on 2026-12-08
    expect(getLastNDaysVN(7, nowMs)).toEqual([
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
      "2026-12-07",
      "2026-12-08",
    ]);
    expect(getLastNDaysVN(1, nowMs)).toEqual(["2026-12-08"]);
  });

  it("marks slots past at or after exact start timestamp", () => {
    const slotStart = Date.parse("2026-12-10T15:00:00+07:00");
    expect(isPastSlot("2026-12-10", "15:00", slotStart - 1)).toBe(false);
    expect(isPastSlot("2026-12-10", "15:00", slotStart)).toBe(true);
    expect(isPastSlot("2026-12-10", "15:00", slotStart + 1000)).toBe(true);
  });

  it("checks the 0..30 day VN advance booking window inclusively", () => {
    const nowMs = Date.parse("2026-12-08T10:00:00+07:00");
    expect(isWithinAdvanceWindow("2026-12-07", nowMs)).toBe(false);
    expect(isWithinAdvanceWindow("2026-12-08", nowMs)).toBe(true);
    expect(isWithinAdvanceWindow("2027-01-07", nowMs)).toBe(true); // +30 days
    expect(isWithinAdvanceWindow("2027-01-08", nowMs)).toBe(false); // +31 days
    expect(isWithinAdvanceWindow("2026-12-32", nowMs)).toBe(false); // lexically in range but invalid calendar date
    expect(isWithinAdvanceWindow("2026-02-30", nowMs)).toBe(false);
  });

  it("enforces the exact 2-hour cancellation cutoff in UTC+7", () => {
    const twoHoursBefore = Date.parse("2026-12-10T15:00:00+07:00");
    expect(canCancelBooking("2026-12-10", "17:00", twoHoursBefore - 1000)).toBe(true);
    expect(canCancelBooking("2026-12-10", "17:00", twoHoursBefore)).toBe(true);
    expect(canCancelBooking("2026-12-10", "17:00", twoHoursBefore + 1000)).toBe(false);
  });
});

describe("priceHelper & expandSlots", () => {
  it("expands contiguous 1-hour slot labels and rejects invalid ranges", () => {
    expect(expandSlots("17:00", "20:00")).toEqual(["17:00", "18:00", "19:00"]);
    expect(expandSlots("05:00", "06:00")).toEqual(["05:00"]);
    expect(() => expandSlots("18:00", "18:00")).toThrow();
    expect(() => expandSlots("19:00", "17:00")).toThrow();
  });

  it("identifies exact peak hour boundaries [17, 21)", () => {
    expect(isPeakHour(16)).toBe(false);
    expect(isPeakHour(17)).toBe(true);
    expect(isPeakHour(20)).toBe(true);
    expect(isPeakHour(21)).toBe(false);
  });

  it("throws when calculateBookingQuote receives endTime <= startTime", () => {
    expect(() =>
      calculateBookingQuote({
        pricePerHour: 80000,
        peakPricePerHour: 120000,
        startTime: "18:00",
        endTime: "18:00",
      })
    ).toThrow();
    expect(() =>
      calculateBookingQuote({
        pricePerHour: 80000,
        peakPricePerHour: 120000,
        startTime: "19:00",
        endTime: "17:00",
      })
    ).toThrow();
  });

  it("satisfies pricing invariants across 200 randomized inputs (property-based)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 10_000, max: 500_000 }),
        fc.integer({ min: 10_000, max: 500_000 }),
        fc.integer({ min: 5, max: 22 }),
        fc.integer({ min: 1, max: 4 }),
        fc.integer({ min: 0, max: 10 }),
        fc.integer({ min: 0, max: 10 }),
        (pricePerHour, peakPricePerHour, startHour, rawDuration, racketCount, shuttlecockTubes) => {
          const duration = Math.min(rawDuration, 23 - startHour);
          const startTime = fmtHour(startHour);
          const endTime = fmtHour(startHour + duration);
          const slots = expandSlots(startTime, endTime);

          const quote = calculateBookingQuote({
            pricePerHour,
            peakPricePerHour,
            startTime,
            endTime,
            racketCount,
            shuttlecockTubes,
          });

          const expectedPeakHours = slots.filter((s) => isPeakHour(Number(s.slice(0, 2)))).length;
          expect(slots).toHaveLength(duration);
          expect(quote.durationHours).toBe(duration);
          expect(quote.breakdown.peakHours).toBe(expectedPeakHours);
          expect(quote.breakdown.normalHours).toBe(duration - expectedPeakHours);
          expect(quote.courtPrice).toBe(
            quote.breakdown.normalHours * pricePerHour +
              quote.breakdown.peakHours * peakPricePerHour
          );

          const expectedDiscountPercent = duration >= 2 ? 10 : 0;
          expect(quote.discountPercent).toBe(expectedDiscountPercent);
          expect(quote.discountAmount).toBe(
            Math.round((quote.courtPrice * expectedDiscountPercent) / 100)
          );

          const expectedExtras =
            racketCount * RACKET_PRICE + shuttlecockTubes * SHUTTLECOCK_TUBE_PRICE;
          expect(quote.extrasTotal).toBe(expectedExtras);
          expect(quote.totalPrice).toBe(
            quote.courtPrice - quote.discountAmount + expectedExtras
          );
          expect(quote.totalPrice).toBeGreaterThanOrEqual(0);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe("bookingStateMachine", () => {
  it("exposes locked status sets", () => {
    expect(ACTIVE_SLOT_STATUSES).toEqual(["PENDING", "CONFIRMED", "COMPLETED"]);
    expect(REVENUE_STATUSES).toEqual(["CONFIRMED", "COMPLETED"]);
  });

  it("enforces exact allowed transitions and rejects invalid/unknown ones", () => {
    expect(canTransition("PENDING", "CONFIRMED")).toBe(true);
    expect(canTransition("PENDING", "CANCELLED")).toBe(true);
    expect(canTransition("PENDING", "COMPLETED")).toBe(false);
    expect(canTransition("PENDING", "PENDING")).toBe(false);

    expect(canTransition("CONFIRMED", "COMPLETED")).toBe(true);
    expect(canTransition("CONFIRMED", "CANCELLED")).toBe(true);
    expect(canTransition("CONFIRMED", "PENDING")).toBe(false);

    expect(canTransition("COMPLETED", "CANCELLED")).toBe(false);
    expect(canTransition("CANCELLED", "CONFIRMED")).toBe(false);
    expect(canTransition("UNKNOWN", "CONFIRMED")).toBe(false);
  });

  it("computes validFromStatusesFor and terminal checks accurately", () => {
    expect(validFromStatusesFor("CONFIRMED")).toEqual(["PENDING"]);
    expect(validFromStatusesFor("COMPLETED")).toEqual(["CONFIRMED"]);
    expect(validFromStatusesFor("CANCELLED")).toEqual(["PENDING", "CONFIRMED"]);
    expect(validFromStatusesFor("PENDING")).toEqual([]);
    expect(validFromStatusesFor("UNKNOWN")).toEqual([]);

    expect(isTerminalStatus("PENDING")).toBe(false);
    expect(isTerminalStatus("CONFIRMED")).toBe(false);
    expect(isTerminalStatus("COMPLETED")).toBe(true);
    expect(isTerminalStatus("CANCELLED")).toBe(true);
    expect(isTerminalStatus("UNKNOWN")).toBe(false);
  });

  it("satisfies transition closure invariants across all status pairs (property-based)", () => {
    const statusArb = fc.constantFrom(...BOOKING_STATUSES);
    fc.assert(
      fc.property(statusArb, statusArb, (from, to) => {
        if (isTerminalStatus(from)) {
          expect(canTransition(from, to)).toBe(false);
        }
        expect(canTransition(from, to)).toBe(validFromStatusesFor(to).includes(from));
      }),
      { numRuns: 100 }
    );
  });
});
