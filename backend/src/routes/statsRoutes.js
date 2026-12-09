// @ts-check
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
 *     description: Trả về doanh thu (CONFIRMED + COMPLETED), phân bổ 4 trạng thái, tỷ lệ lấp đầy hôm nay (UTC+7), top 5 sân theo doanh thu và doanh thu 7 ngày gần nhất.
 *     tags: [Stats]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Số liệu thống kê tổng quan
 *       401:
 *         description: Chưa đăng nhập
 *       403:
 *         description: Yêu cầu quyền ADMIN
 */
router.get("/overview", authenticate, authorize("ADMIN"), statsController.getOverviewStats);

module.exports = router;
