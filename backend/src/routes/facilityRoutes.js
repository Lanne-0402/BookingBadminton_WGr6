const router = require("express").Router();
const facilityController = require("../controllers/facilityController");
const { authenticate, authorize } = require("../middlewares/auth");

/**
 * @swagger
 * tags:
 *   name: Facilities
 *   description: Quản lý Cơ sở / Cụm sân cầu lông (TV2)
 */

/**
 * @swagger
 * /api/facilities:
 *   get:
 *     summary: Lấy danh sách cơ sở sân cầu lông
 *     tags: [Facilities]
 *     responses:
 *       200:
 *         description: Danh sách cơ sở
 */
router.get("/", facilityController.getFacilities);
router.get("/:slug", facilityController.getFacilityBySlug);

router.post("/", authenticate, authorize("ADMIN"), facilityController.createFacility);
router.put("/:id", authenticate, authorize("ADMIN"), facilityController.updateFacility);
router.delete("/:id", authenticate, authorize("ADMIN"), facilityController.deleteFacility);

module.exports = router;
