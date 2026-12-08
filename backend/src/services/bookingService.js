// @ts-check
const Court = require("../models/Court");
const Booking = require("../models/Booking");
const {
  parseHour,
  isPeakHour,
  expandSlots,
  calculateBookingQuote,
} = require("../utils/priceHelper");
const {
  MAX_BOOKING_HOURS,
  isPastSlot,
  isWithinAdvanceWindow,
} = require("../utils/timeHelper");
const { ACTIVE_SLOT_STATUSES } = require("../utils/bookingStateMachine");
const { slotHoldService } = require("./slotHoldService");

/**
 * @param {number} status
 * @param {string} message
 */
const httpError = (status, message) => {
  const err = /** @type {Error & { status?: number }} */ (new Error(message));
  err.status = status;
  return err;
};

/**
 * @param {string} courtId
 */
const loadActiveCourtWithFacility = async (courtId) => {
  const court = await Court.findOne({ _id: courtId, isActive: true }).populate("facilityId");
  if (!court || !court.facilityId) {
    throw httpError(404, "Không tìm thấy sân cầu lông");
  }
  const facility = /** @type {any} */ (court.facilityId);
  if (!facility.isActive) {
    throw httpError(404, "Cơ sở sân cầu lông hiện không hoạt động");
  }
  return { court, facility };
};

/**
 * Validate [startTime, endTime) bounds against facility operating hours and max duration.
 * @param {{ startTime: string, endTime: string, openTime: string, closeTime: string }} params
 * @returns {{ slots: string[], durationHours: number }}
 */
const validateOperatingHours = ({ startTime, endTime, openTime, closeTime }) => {
  const startHour = parseHour(startTime);
  const endHour = parseHour(endTime);
  const openHour = parseHour(openTime);
  const closeHour = parseHour(closeTime);
  const durationHours = endHour - startHour;

  if (durationHours <= 0) {
    throw httpError(400, "Giờ kết thúc phải lớn hơn giờ bắt đầu");
  }
  if (durationHours > MAX_BOOKING_HOURS) {
    throw httpError(400, `Mỗi đơn chỉ được đặt tối đa ${MAX_BOOKING_HOURS} giờ liên tiếp`);
  }
  if (startHour < openHour || endHour > closeHour) {
    throw httpError(400, `Khung giờ phải nằm trong giờ mở cửa (${openTime}–${closeTime})`);
  }

  return { slots: expandSlots(startTime, endTime), durationHours };
};

/**
 * @param {{
 *   holdService?: typeof slotHoldService,
 *   nowFn?: () => number
 * }} [options]
 */
const createBookingService = (options = {}) => {
  const holds = options.holdService || slotHoldService;
  const getNow = options.nowFn || (() => Date.now());

  /**
   * GET /api/courts/:courtId/slots?date=YYYY-MM-DD
   * @param {{ courtId: string, date: string, userId?: string }} params
   */
  const getAvailableSlots = async ({ courtId, date, userId }) => {
    const { court, facility } = await loadActiveCourtWithFacility(courtId);
    const openHour = parseHour(facility.openTime);
    const closeHour = parseHour(facility.closeTime);
    const allHours = expandSlots(facility.openTime, facility.closeTime);

    const [activeBookings, holdMap] = await Promise.all([
      Booking.find({
        courtId: court._id,
        date,
        status: { $in: [...ACTIVE_SLOT_STATUSES] },
      })
        .select("slots")
        .lean(),
      holds.getSlotHoldMap(court._id.toString(), date, allHours),
    ]);

    const bookedSet = new Set();
    for (const b of activeBookings) {
      for (const s of b.slots || []) {
        bookedSet.add(s);
      }
    }

    const nowMs = getNow();
    const slots = [];
    for (let h = openHour; h < closeHour; h += 1) {
      const startTime = `${String(h).padStart(2, "0")}:00`;
      const endTime = `${String(h + 1).padStart(2, "0")}:00`;
      const peak = isPeakHour(h);
      const price = peak ? court.peakPricePerHour : court.pricePerHour;

      if (isPastSlot(date, startTime, nowMs)) {
        slots.push({ startTime, endTime, price, isPeak: peak, status: "past" });
      } else if (bookedSet.has(startTime)) {
        slots.push({ startTime, endTime, price, isPeak: peak, status: "booked" });
      } else if (holdMap[startTime]) {
        const holdEntry = holdMap[startTime];
        slots.push({
          startTime,
          endTime,
          price,
          isPeak: peak,
          status: "held",
          heldByMe: Boolean(userId && holdEntry.userId === userId),
          holdExpiresAt: holdEntry.expiresAt,
        });
      } else {
        slots.push({ startTime, endTime, price, isPeak: peak, status: "available" });
      }
    }

    return {
      courtId: court._id.toString(),
      date,
      courtStatus: court.status,
      holdEnabled: holds.isHoldEnabled(),
      openTime: facility.openTime,
      closeTime: facility.closeTime,
      slots,
    };
  };

  /**
   * POST /api/bookings/quote
   * @param {{
   *   courtId: string,
   *   startTime: string,
   *   endTime: string,
   *   racketCount?: number,
   *   shuttlecockTubes?: number
   * }} params
   */
  const getBookingQuote = async ({
    courtId,
    startTime,
    endTime,
    racketCount = 0,
    shuttlecockTubes = 0,
  }) => {
    const { court, facility } = await loadActiveCourtWithFacility(courtId);
    validateOperatingHours({
      startTime,
      endTime,
      openTime: facility.openTime,
      closeTime: facility.closeTime,
    });

    return calculateBookingQuote({
      pricePerHour: court.pricePerHour,
      peakPricePerHour: court.peakPricePerHour,
      startTime,
      endTime,
      racketCount,
      shuttlecockTubes,
    });
  };

  /**
   * POST /api/bookings/holds
   * @param {{ userId: string, courtId: string, date: string, startTime: string, endTime: string }} params
   */
  const createSlotHold = async ({ userId, courtId, date, startTime, endTime }) => {
    if (!holds.isHoldEnabled()) {
      throw httpError(503, "Tính năng giữ chỗ tạm thời đang tắt");
    }

    return holds.withCourtDateLock(courtId, date, async () => {
      const { court, facility } = await loadActiveCourtWithFacility(courtId);
      if (court.status !== "ACTIVE") {
        throw httpError(409, "Sân hiện đang bảo trì, không thể giữ chỗ");
      }

      const { slots } = validateOperatingHours({
        startTime,
        endTime,
        openTime: facility.openTime,
        closeTime: facility.closeTime,
      });

      const nowMs = getNow();
      if (isPastSlot(date, startTime, nowMs)) {
        throw httpError(400, "Không thể giữ chỗ cho khung giờ đã qua");
      }
      if (!isWithinAdvanceWindow(date, nowMs)) {
        throw httpError(400, "Chỉ được đặt sân trong phạm vi tối đa 30 ngày tới");
      }

      const conflict = await Booking.findOne({
        courtId: court._id,
        date,
        status: { $in: [...ACTIVE_SLOT_STATUSES] },
        slots: { $in: slots },
      })
        .select("_id")
        .lean();

      if (conflict) {
        throw httpError(409, "Khung giờ đã có người đặt");
      }

      return holds.acquireUserHold({
        userId,
        courtId: court._id.toString(),
        date,
        startTime,
        endTime,
        slots,
      });
    });
  };

  /**
   * DELETE /api/bookings/holds/:holdId
   * @param {{ holdId: string, userId: string }} params
   */
  const releaseSlotHold = async ({ holdId, userId }) => {
    await holds.releaseUserHold(holdId, userId);
    return { holdId, released: true };
  };

  return {
    getAvailableSlots,
    getBookingQuote,
    createSlotHold,
    releaseSlotHold,
  };
};

const bookingService = createBookingService();

module.exports = {
  createBookingService,
  bookingService,
};
