// @ts-check
const router = require("express").Router();
const bookingController = require("../controllers/bookingController");
const { authenticate, authorize } = require("../middlewares/auth");
const {
  validateQuoteBody,
  validateHoldBody,
  validateHoldIdParam,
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

router.post("/", authenticate, bookingController.createBooking);
router.get("/me", authenticate, bookingController.getMyBookings);
router.get("/:id", authenticate, bookingController.getBookingById);
router.patch("/:id/cancel", authenticate, bookingController.cancelBooking);

// Admin Booking Management
const adminBookingRouter = require("express").Router();
adminBookingRouter.get("/", authenticate, authorize("ADMIN"), bookingController.getAdminBookings);
adminBookingRouter.patch(
  "/:id/status",
  authenticate,
  authorize("ADMIN"),
  bookingController.updateBookingStatus
);

module.exports = {
  bookingRoutes: router,
  adminBookingRoutes: adminBookingRouter,
};
