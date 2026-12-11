const router = require("express").Router();
const { matchedData, query } = require("express-validator");
const courtController = require("../controllers/courtController");
const bookingController = require("../controllers/bookingController");
const { optionalAuthenticate } = require("../middlewares/optionalAuth");
const { validateSlotsQuery, validateSlotStreamQuery } = require("../validators/bookingValidator");
const {
  adminOnly, allowInactiveCatalog, validateCatalogId, validateCatalogBody, serializeCatalogWrite,
} = require("../middlewares/catalog");
const { receiveCourtImages } = require("../middlewares/upload");
const { handleValidation } = require("../middlewares/validate");
const Court = require("../models/Court");
const { maxCatalogSearchLength } = require("../utils/search");

const maxLimit = 50;
const maxPage = Math.floor(Number.MAX_SAFE_INTEGER / maxLimit);
const fields = {
  name: "string",
  slug: "string",
  facilityId: "id",
  surfaceType: "string",
  pricePerHour: "number",
  peakPricePerHour: "number",
  description: "string",
  status: "string",
};

/**
 * @swagger
 * tags:
 *   name: Courts
 *   description: Quản lý và tìm kiếm Sân cầu lông (TV2)
 * components:
 *   schemas:
 *     Court:
 *       type: object
 *       properties:
 *         _id: { type: string }
 *         name: { type: string }
 *         slug: { type: string, example: thu-duc-san-01-tham-pvc }
 *         facilityId:
 *           oneOf:
 *             - type: string
 *             - $ref: '#/components/schemas/Facility'
 *         surfaceType: { type: string, enum: [THAM_PVC, SAN_GO, TIEU_CHUAN] }
 *         pricePerHour: { type: number, example: 80000 }
 *         peakPricePerHour: { type: number, example: 120000 }
 *         description: { type: string }
 *         images:
 *           type: array
 *           items: { type: string }
 *         status: { type: string, enum: [ACTIVE, MAINTENANCE] }
 *         isActive: { type: boolean }
 */

/**
 * @swagger
 * /api/courts:
 *   get:
 *     summary: Lấy danh sách sân (hỗ trợ tìm kiếm, lọc, sắp xếp, phân trang)
 *     tags: [Courts]
 *     security: [{}, { bearerAuth: [] }]
 *     parameters:
 *       - $ref: '#/components/parameters/IncludeInactive'
 *       - in: query
 *         name: q
 *         description: Tìm theo một phần tên sân, không phân biệt hoa thường hoặc dấu tiếng Việt
 *         schema: { type: string, maxLength: 200 }
 *       - in: query
 *         name: facilityId
 *         schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' }
 *       - in: query
 *         name: facility
 *         description: Tên tham số tương đương facilityId. Nếu gửi cả hai, ID phải giống nhau.
 *         schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' }
 *       - in: query
 *         name: district
 *         schema: { type: string, example: Quận 7 }
 *       - in: query
 *         name: surfaceType
 *         schema: { type: string, enum: [THAM_PVC, SAN_GO, TIEU_CHUAN] }
 *       - in: query
 *         name: minPrice
 *         description: Giá giờ thường tối thiểu (đồng)
 *         schema: { type: number, minimum: 0 }
 *       - in: query
 *         name: maxPrice
 *         description: Giá giờ thường tối đa (đồng), không nhỏ hơn minPrice
 *         schema: { type: number, minimum: 0 }
 *       - in: query
 *         name: amenities
 *         description: Cơ sở phải có đủ các tiện ích được chọn
 *         style: form
 *         explode: true
 *         schema:
 *           type: array
 *           items: { type: string }
 *           example: [Wifi, Căn tin]
 *       - in: query
 *         name: sortBy
 *         schema: { type: string, enum: [price, name], default: name }
 *       - in: query
 *         name: order
 *         schema: { type: string, enum: [asc, desc], default: asc }
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 50, default: 9 }
 *     responses:
 *       '200':
 *         description: Danh sách sân có dữ liệu cơ sở và phân trang sau khi lọc
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Court'
 *                 pagination:
 *                   type: object
 *                   properties:
 *                     page: { type: integer, example: 1 }
 *                     limit: { type: integer, example: 9 }
 *                     total: { type: integer, example: 16 }
 *                     totalPages: { type: integer, example: 2 }
 *       '422':
 *         description: Tham số tìm kiếm hoặc phân trang không hợp lệ
 */
router.get(
  "/",
  query("q").optional().isString().bail().trim().isLength({ max: maxCatalogSearchLength })
    .withMessage(`Từ khóa tìm kiếm tối đa ${maxCatalogSearchLength} ký tự`),
  query("facilityId").optional().isString().bail().isMongoId().withMessage("ID cơ sở không hợp lệ"),
  query("facility").optional().isString().bail().isMongoId().withMessage("ID cơ sở không hợp lệ").bail()
    .custom((value, { req }) => req.query.facilityId === undefined
      || value.toLowerCase() === String(req.query.facilityId).toLowerCase())
    .withMessage("facility và facilityId phải cùng chỉ đến một cơ sở"),
  query("district").optional().isString().bail().trim(),
  query("surfaceType").optional().isString().bail().isIn(Court.schema.path("surfaceType").enumValues),
  query("minPrice").optional().isString().bail()
    .isFloat({ min: 0, max: Number.MAX_VALUE }).bail().toFloat(),
  query("maxPrice").optional().isString().bail()
    .isFloat({ min: 0, max: Number.MAX_VALUE }).bail().toFloat()
    .custom((maxPrice, { req }) => {
      const { minPrice } = matchedData(req, { locations: ["query"] });
      return minPrice === undefined || maxPrice >= minPrice;
    })
    .withMessage("Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu"),
  query("amenities").optional()
    .custom((value) => [value].flat().every((item) => typeof item === "string" && item.trim().length > 0))
    .withMessage("Tiện ích phải là chuỗi không rỗng")
    .bail()
    .customSanitizer((value) => [value].flat().map((item) => item.trim())),
  query("sortBy").optional().isString().bail().isIn(["price", "name"]),
  query("order").optional().isString().bail().isIn(["asc", "desc"]),
  query("page").optional().isString().bail().isInt({ min: 1, max: maxPage }).bail().toInt(),
  query("limit").optional().isString().bail().isInt({ min: 1, max: maxLimit }).bail().toInt(),
  handleValidation,
  allowInactiveCatalog,
  courtController.getCourts
);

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

/**
 * @swagger
 * /api/courts/{idOrSlug}:
 *   get:
 *     summary: Xem chi tiết sân và cơ sở trực thuộc
 *     tags: [Courts]
 *     security: [{}, { bearerAuth: [] }]
 *     parameters:
 *       - $ref: '#/components/parameters/IncludeInactive'
 *       - in: path
 *         name: idOrSlug
 *         description: Slug của sân
 *         required: true
 *         schema: { type: string, example: thu-duc-san-01-tham-pvc }
 *     responses:
 *       '200':
 *         description: Chi tiết sân, facilityId chứa dữ liệu cơ sở
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   $ref: '#/components/schemas/Court'
 *       '404':
 *         description: Không tìm thấy sân công khai
 */
router.get("/:slug", allowInactiveCatalog, courtController.getCourtBySlug);

router.post(
  "/",
  ...adminOnly,
  validateCatalogBody(fields, ["name", "facilityId", "pricePerHour", "peakPricePerHour"]),
  serializeCatalogWrite(courtController.createCourt)
);
router.put(
  "/:id",
  ...adminOnly,
  validateCatalogId,
  validateCatalogBody(fields),
  serializeCatalogWrite(courtController.updateCourt)
);
router.post("/:id/images", ...adminOnly, validateCatalogId, receiveCourtImages, courtController.uploadCourtImages);
router.delete("/:id", ...adminOnly, validateCatalogId, serializeCatalogWrite(courtController.deleteCourt));

module.exports = router;
