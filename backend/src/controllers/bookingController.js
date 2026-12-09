// @ts-check
const { bookingService } = require("../services/bookingService");
const { slotStreamService } = require("../services/slotStreamService");

/**
 * GET /api/courts/:courtId/slots/stream (Server-Sent Events)
 * @param {any} req
 * @param {any} res
 */
const streamCourtSlots = (req, res) => {
  slotStreamService.openCourtSlotStream(req, res, {
    courtId: req.params.courtId,
    date: req.query.date ? String(req.query.date) : undefined,
  });
};

/**
 * @param {any} req
 * @param {any} res
 * @param {any} next
 */
const getAvailableSlots = async (req, res, next) => {
  try {
    const data = await bookingService.getAvailableSlots({
      courtId: req.params.courtId,
      date: String(req.query.date),
      userId: req.user?.id,
    });
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
};

/**
 * @param {any} req
 * @param {any} res
 * @param {any} next
 */
const getBookingQuote = async (req, res, next) => {
  try {
    const data = await bookingService.getBookingQuote({
      courtId: req.body.courtId,
      startTime: req.body.startTime,
      endTime: req.body.endTime,
      racketCount: req.body.racketCount ?? 0,
      shuttlecockTubes: req.body.shuttlecockTubes ?? 0,
    });
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
};

/**
 * @param {any} req
 * @param {any} res
 * @param {any} next
 */
const createSlotHold = async (req, res, next) => {
  try {
    const data = await bookingService.createSlotHold({
      userId: req.user.id,
      courtId: req.body.courtId,
      date: req.body.date,
      startTime: req.body.startTime,
      endTime: req.body.endTime,
    });
    return res.status(201).json({
      success: true,
      message: "Giữ chỗ thành công trong 5 phút",
      data,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * @param {any} req
 * @param {any} res
 * @param {any} next
 */
const releaseSlotHold = async (req, res, next) => {
  try {
    const data = await bookingService.releaseSlotHold({
      holdId: req.params.holdId,
      userId: req.user.id,
    });
    return res.json({
      success: true,
      message: "Đã hủy giữ chỗ",
      data,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * @param {any} req
 * @param {any} res
 * @param {any} next
 */
const createBooking = async (req, res, next) => {
  try {
    const data = await bookingService.createBooking({
      userId: req.user.id,
      courtId: req.body.courtId,
      date: req.body.date,
      startTime: req.body.startTime,
      endTime: req.body.endTime,
      customerName: req.body.customerName,
      customerPhone: req.body.customerPhone,
      racketCount: req.body.racketCount ?? 0,
      shuttlecockTubes: req.body.shuttlecockTubes ?? 0,
      note: req.body.note ?? "",
      holdId: req.body.holdId || undefined,
    });
    return res.status(201).json({
      success: true,
      message: "Đặt sân thành công",
      data,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * @param {any} req
 * @param {any} res
 * @param {any} next
 */
const getMyBookings = async (req, res, next) => {
  try {
    const result = await bookingService.getMyBookings({
      userId: req.user.id,
      status: req.query.status ? String(req.query.status) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 10,
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
};

/**
 * @param {any} req
 * @param {any} res
 * @param {any} next
 */
const getBookingById = async (req, res, next) => {
  try {
    const data = await bookingService.getBookingById({
      bookingId: req.params.id,
      userId: req.user.id,
      role: req.user.role,
    });
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
};

/**
 * @param {any} req
 * @param {any} res
 * @param {any} next
 */
const cancelBooking = async (req, res, next) => {
  try {
    const data = await bookingService.cancelBooking({
      bookingId: req.params.id,
      userId: req.user.id,
      cancelReason: req.body.cancelReason ?? "",
    });
    return res.json({
      success: true,
      message: "Hủy đơn đặt sân thành công",
      data,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * @param {any} req
 * @param {any} res
 * @param {any} next
 */
const getAdminBookings = async (req, res, next) => {
  try {
    const result = await bookingService.getAdminBookings({
      q: req.query.q ? String(req.query.q) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      date: req.query.date ? String(req.query.date) : undefined,
      facilityId: req.query.facilityId ? String(req.query.facilityId) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 10,
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
};

/**
 * @param {any} req
 * @param {any} res
 * @param {any} next
 */
const updateBookingStatus = async (req, res, next) => {
  try {
    const data = await bookingService.updateBookingStatus({
      bookingId: req.params.id,
      status: req.body.status,
      cancelReason: req.body.cancelReason,
      adminId: req.user.id,
    });
    return res.json({
      success: true,
      message: "Cập nhật trạng thái đơn thành công",
      data,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/bookings/:id/pay
 * @param {any} req
 * @param {any} res
 * @param {any} next
 */
const payBookingMock = async (req, res, next) => {
  try {
    const data = await bookingService.payBookingMock({
      bookingId: req.params.id,
      userId: req.user.id,
      role: req.user.role,
      paymentMethod: req.body?.paymentMethod || "VIETQR",
    });
    return res.json({
      success: true,
      message: "Thanh toán thành công",
      data,
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getAvailableSlots,
  streamCourtSlots,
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
};
