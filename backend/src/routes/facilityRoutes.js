const router = require("express").Router();
const { query } = require("express-validator");
const facilityController = require("../controllers/facilityController");
const {
  adminOnly, allowInactiveCatalog, validateCatalogId, validateCatalogBody, serializeCatalogWrite,
} = require("../middlewares/catalog");
const { handleValidation } = require("../middlewares/validate");
const { maxCatalogSearchLength } = require("../utils/search");

const fields = {
  name: "string",
  slug: "string",
  district: "string",
  address: "string",
  description: "string",
  openTime: "string",
  closeTime: "string",
  amenities: "strings",
  coverImage: "string",
};

/**
 * @swagger
 * tags:
 *   name: Facilities
 *   description: Quản lý Cơ sở / Cụm sân cầu lông (TV2)
 * components:
 *   schemas:
 *     Facility:
 *       type: object
 *       properties:
 *         _id: { type: string }
 *         name: { type: string }
 *         slug: { type: string, example: cum-san-cau-long-thu-duc-arena }
 *         district: { type: string, example: TP. Thủ Đức }
 *         address: { type: string }
 *         description: { type: string }
 *         openTime: { type: string, example: "05:00" }
 *         closeTime: { type: string, example: "23:00" }
 *         amenities:
 *           type: array
 *           items: { type: string }
 *         coverImage: { type: string }
 *         isActive: { type: boolean }
 */

/**
 * @swagger
 * /api/facilities:
 *   get:
 *     summary: Lấy danh sách cơ sở sân cầu lông
 *     tags: [Facilities]
 *     security: [{}, { bearerAuth: [] }]
 *     parameters:
 *       - $ref: '#/components/parameters/IncludeInactive'
 *       - in: query
 *         name: q
 *         description: Tìm theo một phần tên cơ sở, không phân biệt hoa thường hoặc dấu tiếng Việt
 *         schema: { type: string, maxLength: 200 }
 *       - in: query
 *         name: district
 *         schema: { type: string, example: TP. Thủ Đức }
 *     responses:
 *       '200':
 *         description: Danh sách cơ sở công khai kèm số sân công khai
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: array
 *                   items:
 *                     allOf:
 *                       - $ref: '#/components/schemas/Facility'
 *                       - type: object
 *                         properties:
 *                           courtCount: { type: integer, example: 4 }
 *       '422':
 *         description: Tham số lọc không hợp lệ
 */
router.get(
  "/",
  query("q").optional().isString().bail().trim().isLength({ max: maxCatalogSearchLength })
    .withMessage(`Từ khóa tìm kiếm tối đa ${maxCatalogSearchLength} ký tự`),
  query("district").optional().isString().bail().trim(),
  handleValidation,
  allowInactiveCatalog,
  facilityController.getFacilities
);

/**
 * @swagger
 * /api/facilities/{idOrSlug}:
 *   get:
 *     summary: Xem chi tiết cơ sở và các sân công khai trực thuộc
 *     tags: [Facilities]
 *     security: [{}, { bearerAuth: [] }]
 *     parameters:
 *       - $ref: '#/components/parameters/IncludeInactive'
 *       - in: path
 *         name: idOrSlug
 *         description: Slug của cơ sở
 *         required: true
 *         schema: { type: string, example: cum-san-cau-long-thu-duc-arena }
 *     responses:
 *       '200':
 *         description: Chi tiết cơ sở
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   allOf:
 *                     - $ref: '#/components/schemas/Facility'
 *                     - type: object
 *                       properties:
 *                         courts:
 *                           type: array
 *                           items:
 *                             $ref: '#/components/schemas/Court'
 *       '404':
 *         description: Không tìm thấy cơ sở công khai
 */
router.get("/:slug", allowInactiveCatalog, facilityController.getFacilityBySlug);

router.post(
  "/",
  ...adminOnly,
  validateCatalogBody(fields, ["name", "district", "address"]),
  serializeCatalogWrite(facilityController.createFacility)
);
router.put(
  "/:id",
  ...adminOnly,
  validateCatalogId,
  validateCatalogBody(fields),
  serializeCatalogWrite(facilityController.updateFacility)
);
router.delete("/:id", ...adminOnly, validateCatalogId, serializeCatalogWrite(facilityController.deleteFacility));

module.exports = router;
