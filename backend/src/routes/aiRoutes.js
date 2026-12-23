// @ts-check
const router = require("express").Router();
const { rateLimit } = require("express-rate-limit");
const aiController = require("../controllers/aiController");
const { optionalAuthenticate } = require("../middlewares/optionalAuth");
const { validateAiChatBody } = require("../validators/aiValidator");

/** @param {any} req */
const aiRateLimitKey = (req) => (req.user?.id ? `user:${req.user.id}` : req.ip || "unknown");

/**
 * Build a 429 JSON handler exposing retryAfterSeconds in the body (works across CORS without extra exposed headers).
 * @param {string} message
 * @param {number} defaultRetrySec
 */
const createRateLimitHandler = (message, defaultRetrySec) => (/** @type {any} */ req, /** @type {any} */ res) => {
  const resetTime = req.rateLimit?.resetTime;
  const resetMs = resetTime instanceof Date ? resetTime.getTime() - Date.now() : defaultRetrySec * 1000;
  const retryAfterSeconds = Math.max(1, Math.ceil(resetMs / 1000));
  return res.status(429).json({
    success: false,
    message,
    retryAfterSeconds,
  });
};

const aiBurstLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 12,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: aiRateLimitKey,
  skip: () => process.env.DISABLE_RATE_LIMIT === "true",
  handler: createRateLimitHandler(
    "Bạn gửi tin nhắn hơi nhanh, vui lòng chờ vài giây rồi thử lại",
    15
  ),
});

const aiWindowLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: (req) => (/** @type {any} */ (req).user?.id ? 80 : 30),
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: aiRateLimitKey,
  skip: () => process.env.DISABLE_RATE_LIMIT === "true",
  handler: createRateLimitHandler(
    "Bạn gửi quá nhiều yêu cầu cho trợ lý AI, vui lòng thử lại sau ít phút",
    60
  ),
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
 *                   lastIntent: { type: object }
 *                   lastRecommendations:
 *                     type: array
 *                     maxItems: 3
 *                     items:
 *                       type: object
 *                       properties:
 *                         courtId: { type: string }
 *                         date: { type: string }
 *                         startTime: { type: string }
 *                         endTime: { type: string }
 *     responses:
 *       200:
 *         description: Phản hồi kèm danh sách sân gợi ý và báo giá thật từ máy chủ
 *       422:
 *         description: Dữ liệu không hợp lệ
 *       429:
 *         description: Vượt giới hạn tần suất gửi tin nhắn (kèm retryAfterSeconds)
 */
router.post(
  "/assistant",
  optionalAuthenticate,
  aiBurstLimiter,
  aiWindowLimiter,
  validateAiChatBody,
  aiController.chatWithAssistant
);

module.exports = router;
