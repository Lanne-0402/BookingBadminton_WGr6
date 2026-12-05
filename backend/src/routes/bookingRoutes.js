const router = require("express").Router();
const bookingController = require("../controllers/bookingController");
const { authenticate, authorize } = require("../middlewares/auth");

/**
 * @swagger
 * tags:
 *   name: Bookings
 *   description: Đặt lịch sân, báo giá tự động và quản lý đơn đặt (TV3)
 */

/**
 * @swagger
 * /api/bookings/quote:
 *   post:
 *     summary: Tính báo giá đặt sân tự động (giờ thường/cao điểm, giảm giá >= 2h, phụ kiện)
 *     tags: [Bookings]
 *     responses:
 *       200:
 *         description: Chi tiết báo giá
 */
router.post("/quote", bookingController.getBookingQuote);

router.post("/", authenticate, bookingController.createBooking);
router.get("/me", authenticate, bookingController.getMyBookings);
router.get("/:id", authenticate, bookingController.getBookingById);
router.patch("/:id/cancel", authenticate, bookingController.cancelBooking);

// Admin Booking Management
const adminBookingRouter = require("express").Router();
adminBookingRouter.get("/", authenticate, authorize("ADMIN"), bookingController.getAdminBookings);
adminBookingRouter.patch("/:id/status", authenticate, authorize("ADMIN"), bookingController.updateBookingStatus);

module.exports = {
  bookingRoutes: router,
  adminBookingRoutes: adminBookingRouter,
};
