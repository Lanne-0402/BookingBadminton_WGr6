// @ts-check
const { bookingService } = require("../services/bookingService");

/**
 * @param {string} name
 */
const notImplemented = (name) => (_req, res) =>
  res.status(501).json({
    success: false,
    message: `Endpoint ${name} chưa được hiện thực (TV3 đang phát triển)`,
  });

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

module.exports = {
  getAvailableSlots,
  getBookingQuote,
  createSlotHold,
  releaseSlotHold,
  createBooking: notImplemented("POST /api/bookings"),
  getMyBookings: notImplemented("GET /api/bookings/me"),
  getBookingById: notImplemented("GET /api/bookings/:id"),
  cancelBooking: notImplemented("PATCH /api/bookings/:id/cancel"),
  getAdminBookings: notImplemented("GET /api/admin/bookings"),
  updateBookingStatus: notImplemented("PATCH /api/admin/bookings/:id/status"),
};
