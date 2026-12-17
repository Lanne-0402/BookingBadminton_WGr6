// @ts-check
const router = require("express").Router();
const { rateLimit } = require("express-rate-limit");
const aiController = require("../controllers/aiController");
const { optionalAuthenticate } = require("../middlewares/optionalAuth");
const { validateAiChatBody } = require("../validators/aiValidator");

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: () => process.env.DISABLE_RATE_LIMIT === "true",
  message: {
    success: false,
    message: "Bạn gửi quá nhiều yêu cầu cho trợ lý AI, vui lòng thử lại sau 15 phút",
  },
});

/**
 * @swagger
 * tags:
 *   name: AI Assistant
 *   description: Trợ lý AI hỗ trợ tìm sân trống, báo giá và đặt lịch nhanh bằng tiếng Việt
 */

/**
 * @swagger
 * /api/ai/assistant:
 *   post:
 *     summary: Hỏi trợ lý AI tìm sân trống, báo giá hoặc xem lịch đặt cá nhân
 *     tags: [AI Assistant]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [message]
 *             properties:
 *               message: { type: string, example: "Tìm sân thảm PVC tối mai 18h-20h + 2 vợt" }
 *               history:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     role: { type: string, enum: [user, assistant] }
 *                     content: { type: string }
 *               context:
 *                 type: object
 *                 properties:
 *                   courtId: { type: string }
 *                   date: { type: string, example: "2026-12-20" }
 *     responses:
 *       200:
 *         description: Phản hồi kèm danh sách sân gợi ý và báo giá thật từ máy chủ
 *       422:
 *         description: Dữ liệu không hợp lệ
 */
router.post(
  "/assistant",
  aiLimiter,
  optionalAuthenticate,
  validateAiChatBody,
  aiController.chatWithAssistant
);

module.exports = router;
