// @ts-check
const mongoose = require("mongoose");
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
  getTodayDateVN,
  isPastSlot,
  isWithinAdvanceWindow,
  canCancelBooking,
} = require("../utils/timeHelper");
const {
  ACTIVE_SLOT_STATUSES,
  isTerminalStatus,
  validFromStatusesFor,
} = require("../utils/bookingStateMachine");
const { logEvent } = require("../utils/logger");
const { slotHoldService } = require("./slotHoldService");
const { slotStreamService } = require("./slotStreamService");

const MAX_PENDING_BOOKINGS_PER_USER = 5;
const PENDING_EXPIRY_MS = 15 * 60 * 1000;

/**
 * Persist a Booking (plus its pre-save Counter increment) inside a MongoDB transaction
 * when running on a Replica Set (e.g. Atlas), falling back gracefully on standalone instances.
 * @param {Record<string, unknown>} doc
 */
const persistBookingWithOptionalTransaction = async (doc) => {
  const session = await mongoose.startSession();
  try {
    /** @type {any} */
    let created = null;
    await session.withTransaction(async () => {
      const [item] = await Booking.create([doc], { session });
      created = item;
    });
    return created;
  } catch (err) {
    const e = /** @type {{ code?: number, codeName?: string, message?: string }} */ (err);
    const unsupported =
      e?.code === 20 ||
      e?.codeName === "IllegalOperation" ||
      (typeof e?.message === "string" &&
        e.message.includes("Transaction numbers are only allowed on a replica set"));
    if (unsupported) {
      return Booking.create(doc);
    }
    throw err;
  } finally {
    await session.endSession();
  }
};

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
   * Lazy-expire unpaid PENDING bookings past `expiresAt` so abandoned bookings
   * release slots and free the user's active pending quota without deleting history.
   * @param {number} [nowMs]
   */
  const expireStalePendingBookings = async (nowMs = getNow()) => {
    const stale = await Booking.find({
      status: "PENDING",
      paymentStatus: "UNPAID",
      expiresAt: { $ne: null, $lte: new Date(nowMs) },
    })
      .select("_id courtId date")
      .lean();

    if (stale.length === 0) return 0;

    const ids = stale.map((item) => item._id);
    const result = await Booking.updateMany(
      { _id: { $in: ids }, status: "PENDING", paymentStatus: "UNPAID" },
      { $set: { status: "CANCELLED", cancelReason: "Quá hạn thanh toán", expiresAt: null } }
    );

    if (result.modifiedCount > 0) {
      const seen = new Set();
      for (const item of stale) {
        const key = `${item.courtId.toString()}:${item.date}`;
        if (!seen.has(key)) {
          seen.add(key);
          slotStreamService.emitSlotChange({
            courtId: item.courtId.toString(),
            date: item.date,
            type: "booking.cancelled",
          });
        }
      }
      logEvent("info", "booking.pending_expired", { count: result.modifiedCount });
    }
    return result.modifiedCount;
  };

  /**
   * GET /api/courts/:courtId/slots?date=YYYY-MM-DD
   * @param {{ courtId: string, date: string, userId?: string }} params
   */
  const getAvailableSlots = async ({ courtId, date, userId }) => {
    await expireStalePendingBookings();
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
    await expireStalePendingBookings(nowMs);
    if (isPastSlot(date, startTime, nowMs)) {
      throw httpError(400, "Không thể giữ chỗ cho khung giờ đã qua");
    }
    if (!isWithinAdvanceWindow(date, nowMs)) {
      throw httpError(400, "Chỉ được đặt sân trong phạm vi tối đa 30 ngày tới");
    }

    const activePendingCount = await Booking.countDocuments({
      userId,
      status: "PENDING",
      date: { $gte: getTodayDateVN(nowMs) },
    });
    if (activePendingCount >= MAX_PENDING_BOOKINGS_PER_USER) {
      throw httpError(
        409,
        `Bạn đang có ${MAX_PENDING_BOOKINGS_PER_USER} đơn chờ xác nhận chưa xử lý, vui lòng thanh toán hoặc hủy bớt trước khi đặt thêm`
      );
    }

    const canonicalCourtId = court._id.toString();
    const acquired = await holds.withCourtDateLock(canonicalCourtId, date, async () => {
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

      return holds.acquireUserHoldWithMeta({
        userId,
        courtId: canonicalCourtId,
        date,
        startTime,
        endTime,
        slots,
      });
    });

    if (acquired.action === "resized") {
      slotStreamService.emitSlotChange({
        courtId: acquired.hold.courtId,
        date: acquired.hold.date,
        type: "hold.updated",
      });
    } else if (acquired.action === "replaced" && acquired.evictedHold) {
      const evicted = acquired.evictedHold;
      if (evicted.courtId !== acquired.hold.courtId || evicted.date !== acquired.hold.date) {
        slotStreamService.emitSlotChange({
          courtId: evicted.courtId,
          date: evicted.date,
          type: "hold.released",
        });
        slotStreamService.emitSlotChange({
          courtId: acquired.hold.courtId,
          date: acquired.hold.date,
          type: "hold.created",
        });
      } else {
        slotStreamService.emitSlotChange({
          courtId: acquired.hold.courtId,
          date: acquired.hold.date,
          type: "hold.updated",
        });
      }
    } else if (acquired.action === "created") {
      slotStreamService.emitSlotChange({
        courtId: acquired.hold.courtId,
        date: acquired.hold.date,
        type: "hold.created",
      });
    }

    return acquired.hold;
  };

  /**
   * DELETE /api/bookings/holds/:holdId
   * @param {{ holdId: string, userId: string }} params
   */
  const releaseSlotHold = async ({ holdId, userId }) => {
    const releasedHold = await holds.releaseUserHold(holdId, userId);
    if (releasedHold?.courtId) {
      slotStreamService.emitSlotChange({
        courtId: releasedHold.courtId,
        date: releasedHold.date,
        type: "hold.released",
      });
    } else {
      slotStreamService.emitSlotChange({ courtId: "*", type: "hold.released" });
    }
    return { holdId, released: true };
  };

  /**
   * POST /api/bookings
   * @param {{
   *   userId: string,
   *   courtId: string,
   *   date: string,
   *   startTime: string,
   *   endTime: string,
   *   customerName: string,
   *   customerPhone: string,
   *   racketCount?: number,
   *   shuttlecockTubes?: number,
   *   note?: string,
   *   holdId?: string
   * }} params
   */
  const createBooking = async ({
    userId,
    courtId,
    date,
    startTime,
    endTime,
    customerName,
    customerPhone,
    racketCount = 0,
    shuttlecockTubes = 0,
    note = "",
    holdId,
  }) => {
    const { court, facility } = await loadActiveCourtWithFacility(courtId);
    if (court.status !== "ACTIVE") {
      throw httpError(409, "Sân hiện đang bảo trì, không thể đặt lịch");
    }

    const { slots } = validateOperatingHours({
      startTime,
      endTime,
      openTime: facility.openTime,
      closeTime: facility.closeTime,
    });

    const nowMs = getNow();
    await expireStalePendingBookings(nowMs);
    if (isPastSlot(date, startTime, nowMs)) {
      throw httpError(400, "Không thể đặt sân cho khung giờ đã qua");
    }
    if (!isWithinAdvanceWindow(date, nowMs)) {
      throw httpError(400, "Chỉ được đặt sân trong phạm vi tối đa 30 ngày tới");
    }

    const canonicalCourtId = court._id.toString();
    return holds.withCourtDateLock(canonicalCourtId, date, async () => {
      const activePendingCount = await Booking.countDocuments({
        userId,
        status: "PENDING",
        date: { $gte: getTodayDateVN(nowMs) },
      });
      if (activePendingCount >= MAX_PENDING_BOOKINGS_PER_USER) {
        throw httpError(
          409,
          `Bạn đang có ${MAX_PENDING_BOOKINGS_PER_USER} đơn chờ xác nhận chưa xử lý, vui lòng thanh toán hoặc hủy bớt trước khi đặt thêm`
        );
      }

      await holds.assertCanBookSlots({
        userId,
        courtId: canonicalCourtId,
        date,
        startTime,
        endTime,
        slots,
        holdId,
      });

      const conflict = await Booking.findOne({
        courtId: court._id,
        date,
        status: { $in: [...ACTIVE_SLOT_STATUSES] },
        slots: { $in: slots },
      })
        .select("_id")
        .lean();

      if (conflict) {
        logEvent("info", "booking.conflict", { courtId, date, slots, userId });
        throw httpError(409, "Khung giờ đã có người đặt");
      }

      const quote = calculateBookingQuote({
        pricePerHour: court.pricePerHour,
        peakPricePerHour: court.peakPricePerHour,
        startTime,
        endTime,
        racketCount,
        shuttlecockTubes,
      });

      if (quote.totalPrice < 0) {
        throw httpError(500, "Lỗi tính giá: tổng tiền âm");
      }
      if (quote.discountAmount > quote.courtPrice) {
        throw httpError(500, "Lỗi tính giá: giảm giá vượt tiền sân");
      }
      if (slots.length !== quote.durationHours) {
        throw httpError(500, "Lỗi tính giá: số khung giờ không khớp thời lượng");
      }

      let booking;
      try {
        booking = await persistBookingWithOptionalTransaction({
          userId,
          courtId: court._id,
          facilityId: facility._id,
          customerName,
          customerPhone,
          date,
          startTime,
          endTime,
          durationHours: quote.durationHours,
          slots,
          extras: {
            racketCount,
            shuttlecockTubes,
            extrasTotal: quote.extrasTotal,
          },
          courtPrice: quote.courtPrice,
          discountAmount: quote.discountAmount,
          totalPrice: quote.totalPrice,
          status: "PENDING",
          note,
          expiresAt: new Date(nowMs + PENDING_EXPIRY_MS),
        });
      } catch (err) {
        const mongoErr = /** @type {{ code?: number, keyPattern?: Record<string, unknown> }} */ (err);
        if (mongoErr && mongoErr.code === 11000 && mongoErr.keyPattern?.slots) {
          logEvent("info", "booking.conflict", { courtId, date, slots, userId, layer: "db_index" });
          throw httpError(409, "Khung giờ đã có người đặt");
        }
        throw err;
      }

      await holds.consumeUserHoldAfterBooking({
        userId,
        courtId: court._id.toString(),
        date,
        slots,
        holdId,
      });

      logEvent("info", "booking.created", {
        bookingId: booking._id.toString(),
        bookingCode: booking.bookingCode,
        courtId: court._id.toString(),
        date,
        slots,
        totalPrice: booking.totalPrice,
        userId,
      });

      slotStreamService.emitSlotChange({
        courtId: court._id.toString(),
        date,
        type: "booking.created",
      });

      return booking;
    });
  };

  /**
   * GET /api/bookings/me
   * @param {{ userId: string, status?: string, page?: number, limit?: number }} params
   */
  const getMyBookings = async ({ userId, status, page = 1, limit = 10 }) => {
    await expireStalePendingBookings();
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(50, Math.max(1, limit));
    /** @type {Record<string, unknown>} */
    const filter = { userId };
    if (status) {
      filter.status = status;
    }

    const [data, total] = await Promise.all([
      Booking.find(filter)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .populate("courtId", "name slug surfaceType images pricePerHour peakPricePerHour")
        .populate("facilityId", "name slug district address openTime closeTime")
        .lean(),
      Booking.countDocuments(filter),
    ]);

    return {
      data,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  };

  /**
   * GET /api/bookings/:id
   * @param {{ bookingId: string, userId: string, role: string }} params
   */
  const getBookingById = async ({ bookingId, userId, role }) => {
    const booking = await Booking.findById(bookingId)
      .populate("courtId", "name slug surfaceType images pricePerHour peakPricePerHour")
      .populate("facilityId", "name slug district address openTime closeTime")
      .populate("userId", "name email phone");

    if (!booking) {
      throw httpError(404, "Không tìm thấy đơn đặt sân");
    }

    const ownerObj = /** @type {any} */ (booking.userId);
    const ownerId = ownerObj && ownerObj._id ? ownerObj._id.toString() : String(booking.userId);
    if (role !== "ADMIN" && ownerId !== userId) {
      throw httpError(403, "Bạn không có quyền xem đơn đặt sân này");
    }

    return booking;
  };

  /**
   * PATCH /api/bookings/:id/cancel
   * @param {{ bookingId: string, userId: string, cancelReason?: string }} params
   */
  const cancelBooking = async ({ bookingId, userId, cancelReason = "" }) => {
    const existing = await Booking.findById(bookingId).lean();
    if (!existing) {
      throw httpError(404, "Không tìm thấy đơn đặt sân");
    }
    if (existing.userId.toString() !== userId) {
      throw httpError(403, "Bạn không có quyền hủy đơn đặt sân này");
    }
    if (isTerminalStatus(existing.status)) {
      throw httpError(409, "Đơn đặt sân đã hoàn thành hoặc đã bị hủy trước đó");
    }
    if (!canCancelBooking(existing.date, existing.startTime, getNow())) {
      throw httpError(409, "Chỉ được hủy lịch trước giờ chơi tối thiểu 2 tiếng");
    }

    const updated = await Booking.findOneAndUpdate(
      { _id: bookingId, userId, status: { $in: ["PENDING", "CONFIRMED"] } },
      /** @type {any} */ ([
        {
          $set: {
            status: "CANCELLED",
            cancelReason,
            expiresAt: null,
            paymentStatus: {
              $cond: [{ $eq: ["$paymentStatus", "PAID"] }, "REFUNDED", "$paymentStatus"],
            },
          },
        },
      ]),
      { new: true }
    );

    if (!updated) {
      throw httpError(409, "Trạng thái đơn đã thay đổi, không thể hủy");
    }

    logEvent("info", "booking.cancelled", {
      bookingId: updated._id.toString(),
      bookingCode: updated.bookingCode,
      userId,
    });

    slotStreamService.emitSlotChange({
      courtId: updated.courtId.toString(),
      date: updated.date,
      type: "booking.cancelled",
    });

    return updated;
  };

  /**
   * GET /api/admin/bookings
   * @param {{
   *   q?: string,
   *   status?: string,
   *   date?: string,
   *   facilityId?: string,
   *   page?: number,
   *   limit?: number
   * }} params
   */
  const getAdminBookings = async ({ q, status, date, facilityId, page = 1, limit = 10 }) => {
    await expireStalePendingBookings();
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(50, Math.max(1, limit));
    /** @type {Record<string, unknown>} */
    const filter = {};

    if (status) filter.status = status;
    if (date) filter.date = date;
    if (facilityId) filter.facilityId = facilityId;

    if (q && q.trim()) {
      const escaped = q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");
      filter.$or = [
        { bookingCode: regex },
        { customerName: regex },
        { customerPhone: regex },
      ];
    }

    const [data, total] = await Promise.all([
      Booking.find(filter)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .populate("courtId", "name slug surfaceType pricePerHour peakPricePerHour")
        .populate("facilityId", "name slug district address")
        .populate("userId", "name email phone")
        .lean(),
      Booking.countDocuments(filter),
    ]);

    return {
      data,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  };

  /**
   * PATCH /api/admin/bookings/:id/status
   * @param {{ bookingId: string, status: string, cancelReason?: string, adminId: string }} params
   */
  const updateBookingStatus = async ({ bookingId, status, cancelReason, adminId }) => {
    const allowedFrom = validFromStatusesFor(status);
    if (allowedFrom.length === 0) {
      const exists = await Booking.exists({ _id: bookingId });
      if (!exists) {
        throw httpError(404, "Không tìm thấy đơn đặt sân");
      }
      throw httpError(409, `Không thể chuyển trạng thái đơn sang ${status}`);
    }

    /** @type {any} */
    const updateDoc =
      status === "CANCELLED"
        ? [
            {
              $set: {
                status: "CANCELLED",
                expiresAt: null,
                ...(typeof cancelReason === "string" ? { cancelReason } : {}),
                paymentStatus: {
                  $cond: [{ $eq: ["$paymentStatus", "PAID"] }, "REFUNDED", "$paymentStatus"],
                },
              },
            },
          ]
        : { $set: { status, expiresAt: null } };

    const updated = await Booking.findOneAndUpdate(
      { _id: bookingId, status: { $in: allowedFrom } },
      updateDoc,
      { new: true }
    )
      .populate("courtId", "name slug surfaceType")
      .populate("facilityId", "name slug district")
      .populate("userId", "name email phone");

    if (!updated) {
      const exists = await Booking.exists({ _id: bookingId });
      if (!exists) {
        throw httpError(404, "Không tìm thấy đơn đặt sân");
      }
      throw httpError(409, `Chuyển trạng thái sang ${status} không hợp lệ từ trạng thái hiện tại`);
    }

    logEvent("info", "booking.status_updated", {
      bookingId: updated._id.toString(),
      bookingCode: updated.bookingCode,
      nextStatus: status,
      adminId,
    });

    if (status === "CANCELLED") {
      const cid =
        updated.courtId && typeof updated.courtId === "object" && "_id" in updated.courtId
          ? String(updated.courtId._id)
          : String(updated.courtId);
      slotStreamService.emitSlotChange({
        courtId: cid,
        date: updated.date,
        type: "booking.cancelled",
      });
    }

    return updated;
  };

  /**
   * POST /api/bookings/:id/pay (Mock VietQR / Cash confirmation)
   * @param {{ bookingId: string, userId: string, role: string, paymentMethod?: "VIETQR" | "CASH" }} params
   */
  const payBookingMock = async ({ bookingId, userId, role, paymentMethod = "VIETQR" }) => {
    const existing = await Booking.findById(bookingId).lean();
    if (!existing) {
      throw httpError(404, "Không tìm thấy đơn đặt sân");
    }
    if (role !== "ADMIN" && existing.userId.toString() !== userId) {
      throw httpError(403, "Bạn không có quyền thanh toán đơn đặt sân này");
    }
    if (existing.status === "CANCELLED") {
      throw httpError(409, "Không thể thanh toán cho đơn đã hủy");
    }
    if (existing.paymentStatus === "PAID") {
      throw httpError(409, "Đơn đặt sân đã được thanh toán trước đó");
    }

    // Only ADMIN can finalize CONFIRMED -> COMPLETED at counter checkout; USER paying a CONFIRMED booking only marks PAID.
    const nextStatus =
      existing.status === "PENDING"
        ? "CONFIRMED"
        : existing.status === "CONFIRMED" && role === "ADMIN"
          ? "COMPLETED"
          : existing.status;
    const updated = await Booking.findOneAndUpdate(
      { _id: bookingId, status: existing.status, paymentStatus: { $ne: "PAID" } },
      {
        $set: {
          status: nextStatus,
          paymentStatus: "PAID",
          paymentMethod,
          paidAt: new Date(getNow()),
          paymentRef: `VQR-${existing.bookingCode}`,
          expiresAt: null,
        },
      },
      { new: true }
    )
      .populate("courtId", "name slug surfaceType")
      .populate("facilityId", "name slug district");

    if (!updated) {
      throw httpError(409, "Trạng thái thanh toán đã thay đổi, vui lòng thử lại");
    }

    logEvent("info", "booking.paid", {
      bookingId: updated._id.toString(),
      bookingCode: updated.bookingCode,
      paymentMethod,
      totalPrice: updated.totalPrice,
      userId,
    });

    return updated;
  };

  return {
    getAvailableSlots,
    getBookingQuote,
    createSlotHold,
    releaseSlotHold,
    createBooking,
    getMyBookings,
    getBookingById,
    cancelBooking,
    payBookingMock,
    getAdminBookings,
    updateBookingStatus,
    expireStalePendingBookings,
  };
};

const bookingService = createBookingService();

module.exports = {
  PENDING_EXPIRY_MS,
  createBookingService,
  bookingService,
};
