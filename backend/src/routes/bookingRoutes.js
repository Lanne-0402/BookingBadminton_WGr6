// @ts-check
const router = require("express").Router();
const bookingController = require("../controllers/bookingController");
const { authenticate, authorize } = require("../middlewares/auth");
const { idempotencyMiddleware } = require("../middlewares/idempotency");
const {
  validateQuoteBody,
  validateHoldBody,
  validateHoldIdParam,
  validateCreateBookingBody,
  validateMyBookingsQuery,
  validateBookingIdParam,
  validateCancelBody,
  validatePayBookingBody,
  validateAdminBookingsQuery,
  validateAdminUpdateStatusBody,
} = require("../validators/bookingValidator");

/**
 * @swagger
 * tags:
 *   name: Bookings
 *   description: Đặt lịch sân, giữ chỗ tạm 5 phút, báo giá tự động và quản lý đơn đặt (TV3)
 */

/**
 * @swagger
 * /api/bookings/quote:
 *   post:
 *     summary: Tính báo giá đặt sân tự động (giờ thường/cao điểm, giảm giá >= 2h, phụ kiện)
 *     tags: [Bookings]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [courtId, startTime, endTime]
 *             properties:
 *               courtId: { type: string }
 *               startTime: { type: string, example: "17:00" }
 *               endTime: { type: string, example: "19:00" }
 *               racketCount: { type: integer, minimum: 0, maximum: 10, default: 0 }
 *               shuttlecockTubes: { type: integer, minimum: 0, maximum: 10, default: 0 }
 *     responses:
 *       200:
 *         description: Chi tiết báo giá
 *       400:
 *         description: Khung giờ vượt quá giới hạn hoặc ngoài giờ mở cửa
 *       422:
 *         description: Dữ liệu không hợp lệ
 */
router.post("/quote", validateQuoteBody, bookingController.getBookingQuote);

/**
 * @swagger
 * /api/bookings/holds:
 *   post:
 *     summary: Giữ chỗ tạm thời trong 5 phút (mỗi user tối đa 1 phiên giữ chỗ active)
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [courtId, date, startTime, endTime]
 *             properties:
 *               courtId: { type: string }
 *               date: { type: string, example: "2026-12-20" }
 *               startTime: { type: string, example: "17:00" }
 *               endTime: { type: string, example: "19:00" }
 *     responses:
 *       201:
 *         description: Giữ chỗ thành công
 *       409:
 *         description: Sân bảo trì hoặc khung giờ đã có người đặt/giữ
 *       503:
 *         description: Tính năng giữ chỗ đang tắt (SLOT_HOLD_ENABLED=false)
 */
router.post("/holds", authenticate, validateHoldBody, bookingController.createSlotHold);

/**
 * @swagger
 * /api/bookings/holds/{holdId}:
 *   delete:
 *     summary: Hủy phiên giữ chỗ chủ động của người dùng hiện tại
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: holdId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Đã hủy giữ chỗ
 *       403:
 *         description: Không phải chủ sở hữu phiên giữ chỗ
 *       404:
 *         description: Không tìm thấy phiên giữ chỗ hoặc đã hết hạn
 */
router.delete(
  "/holds/:holdId",
  authenticate,
  validateHoldIdParam,
  bookingController.releaseSlotHold
);

/**
 * @swagger
 * /api/bookings:
 *   post:
 *     summary: Tạo đơn đặt sân (chống trùng giờ 409, tự tính lại giá trên server)
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [courtId, date, startTime, endTime, customerName, customerPhone]
 *             properties:
 *               courtId: { type: string }
 *               date: { type: string, example: "2026-12-20" }
 *               startTime: { type: string, example: "17:00" }
 *               endTime: { type: string, example: "19:00" }
 *               customerName: { type: string, example: "Nguyễn Văn An" }
 *               customerPhone: { type: string, example: "0912345678" }
 *               racketCount: { type: integer, minimum: 0, maximum: 10 }
 *               shuttlecockTubes: { type: integer, minimum: 0, maximum: 10 }
 *               note: { type: string, maxLength: 300 }
 *               holdId: { type: string }
 *     responses:
 *       201:
 *         description: Tạo đơn đặt sân thành công
 *       400:
 *         description: Quá khứ hoặc vượt giới hạn đặt
 *       409:
 *         description: Trùng khung giờ, sân bảo trì hoặc hold hết hạn
 *       422:
 *         description: Dữ liệu không hợp lệ
 */
router.post(
  "/",
  authenticate,
  idempotencyMiddleware("booking-create"),
  validateCreateBookingBody,
  bookingController.createBooking
);

/**
 * @swagger
 * /api/bookings/me:
 *   get:
 *     summary: Lấy danh sách lịch sử đặt sân của người dùng hiện tại
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [PENDING, CONFIRMED, COMPLETED, CANCELLED] }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 10 }
 *     responses:
 *       200:
 *         description: Danh sách đơn đặt có phân trang
 */
router.get("/me", authenticate, validateMyBookingsQuery, bookingController.getMyBookings);

/**
 * @swagger
 * /api/bookings/{id}:
 *   get:
 *     summary: Xem chi tiết đơn đặt sân (chủ đơn hoặc Admin)
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Chi tiết đơn đặt sân
 *       403:
 *         description: Không có quyền xem đơn của người khác
 *       404:
 *         description: Không tìm thấy đơn đặt sân
 */
router.get("/:id", authenticate, validateBookingIdParam, bookingController.getBookingById);

/**
 * @swagger
 * /api/bookings/{id}/cancel:
 *   patch:
 *     summary: Người dùng hủy đơn đặt sân (chặn 409 nếu còn < 2 tiếng hoặc đã kết thúc)
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               cancelReason: { type: string, maxLength: 300 }
 *     responses:
 *       200:
 *         description: Hủy đơn thành công
 *       403:
 *         description: Không phải chủ đơn
 *       409:
 *         description: Quá hạn hủy (< 2 tiếng) hoặc trạng thái đã kết thúc
 */
router.patch("/:id/cancel", authenticate, validateCancelBody, bookingController.cancelBooking);

/**
 * @swagger
 * /api/bookings/{id}/pay:
 *   post:
 *     summary: Xác nhận thanh toán mô phỏng VietQR / Tiền mặt cho đơn đặt sân
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               paymentMethod: { type: string, enum: [VIETQR, CASH], default: VIETQR }
 *     responses:
 *       200:
 *         description: Thanh toán thành công (tự động xác nhận đơn PENDING -> CONFIRMED)
 *       409:
 *         description: Đơn đã thanh toán hoặc đã bị hủy
 */
router.post(
  "/:id/pay",
  authenticate,
  idempotencyMiddleware("booking-pay"),
  validateBookingIdParam,
  validatePayBookingBody,
  bookingController.payBookingMock
);

// Admin Booking Management
const adminBookingRouter = require("express").Router();

/**
 * @swagger
 * /api/admin/bookings:
 *   get:
 *     summary: Admin xem và lọc toàn bộ đơn đặt sân
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: q
 *         schema: { type: string }
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [PENDING, CONFIRMED, COMPLETED, CANCELLED] }
 *       - in: query
 *         name: date
 *         schema: { type: string, example: "2026-12-20" }
 *       - in: query
 *         name: facilityId
 *         schema: { type: string }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 10 }
 *     responses:
 *       200:
 *         description: Danh sách toàn bộ đơn đặt có phân trang
 */
adminBookingRouter.get(
  "/",
  authenticate,
  authorize("ADMIN"),
  validateAdminBookingsQuery,
  bookingController.getAdminBookings
);

/**
 * @swagger
 * /api/admin/bookings/{id}/status:
 *   patch:
 *     summary: Admin duyệt hoặc chuyển trạng thái đơn theo state machine chặt
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status]
 *             properties:
 *               status: { type: string, enum: [CONFIRMED, COMPLETED, CANCELLED] }
 *               cancelReason: { type: string, maxLength: 300 }
 *     responses:
 *       200:
 *         description: Cập nhật trạng thái thành công
 *       409:
 *         description: Chuyển trạng thái không hợp lệ hoặc đơn đã kết thúc
 */
adminBookingRouter.patch(
  "/:id/status",
  authenticate,
  authorize("ADMIN"),
  validateAdminUpdateStatusBody,
  bookingController.updateBookingStatus
);

module.exports = {
  bookingRoutes: router,
  adminBookingRoutes: adminBookingRouter,
};
