const router = require("express").Router();
const statsController = require("../controllers/statsController");
const { authenticate, authorize } = require("../middlewares/auth");

/**
 * @swagger
 * tags:
 *   name: Stats
 *   description: Thống kê doanh thu, tỷ lệ lấp đầy và top sân (TV3)
 */

/**
 * @swagger
 * /api/stats/overview:
 *   get:
 *     summary: Lấy số liệu tổng quan cho Admin Dashboard
 *     tags: [Stats]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Số liệu thống kê tổng quan
 */
router.get("/overview", authenticate, authorize("ADMIN"), statsController.getOverviewStats);

module.exports = router;
