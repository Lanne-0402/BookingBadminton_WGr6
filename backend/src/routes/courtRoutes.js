const router = require("express").Router();
const courtController = require("../controllers/courtController");
const bookingController = require("../controllers/bookingController");
const { authenticate, authorize } = require("../middlewares/auth");
const { optionalAuthenticate } = require("../middlewares/optionalAuth");
const { validateSlotsQuery, validateSlotStreamQuery } = require("../validators/bookingValidator");

/**
 * @swagger
 * tags:
 *   name: Courts
 *   description: Quản lý và tìm kiếm Sân cầu lông (TV2)
 */

/**
 * @swagger
 * /api/courts:
 *   get:
 *     summary: Lấy danh sách sân (hỗ trợ tìm kiếm, lọc, sắp xếp, phân trang)
 *     tags: [Courts]
 *     responses:
 *       200:
 *         description: Danh sách sân có phân trang
 */
router.get("/", courtController.getCourts);

/**
 * @swagger
 * /api/courts/{courtId}/slots:
 *   get:
 *     summary: Xem danh sách khung giờ trống theo ngày (TV3)
 *     tags: [Bookings]
 *     parameters:
 *       - in: path
 *         name: courtId
 *         required: true
 *         schema: { type: string }
 *       - in: query
 *         name: date
 *         required: true
 *         schema: { type: string, example: "2026-12-10" }
 *     responses:
 *       200:
 *         description: Danh sách khung giờ available / booked / past
 */
router.get(
  "/:courtId/slots",
  optionalAuthenticate,
  validateSlotsQuery,
  bookingController.getAvailableSlots
);

/**
 * @swagger
 * /api/courts/{courtId}/slots/stream:
 *   get:
 *     summary: Luồng SSE cập nhật trạng thái khung giờ theo thời gian thực (TV3)
 *     tags: [Bookings]
 *     parameters:
 *       - in: path
 *         name: courtId
 *         required: true
 *         schema: { type: string }
 *       - in: query
 *         name: date
 *         schema: { type: string, example: "2026-12-10" }
 *     responses:
 *       200:
 *         description: Luồng text/event-stream
 */
router.get(
  "/:courtId/slots/stream",
  validateSlotStreamQuery,
  bookingController.streamCourtSlots
);

router.get("/:slug", courtController.getCourtBySlug);

router.post("/", authenticate, authorize("ADMIN"), courtController.createCourt);
router.put("/:id", authenticate, authorize("ADMIN"), courtController.updateCourt);
router.post("/:id/images", authenticate, authorize("ADMIN"), courtController.uploadCourtImages);
router.delete("/:id", authenticate, authorize("ADMIN"), courtController.deleteCourt);

module.exports = router;
