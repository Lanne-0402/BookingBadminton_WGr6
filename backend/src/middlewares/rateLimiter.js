const rateLimit = require("express-rate-limit");

const skipIfDisabled = () => process.env.DISABLE_RATE_LIMIT === "true";

/**
 * Giới hạn chung cho toàn bộ /api/* (200 request / 15 phút / IP)
 */
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: skipIfDisabled,
  message: {
    success: false,
    message: "Quá nhiều yêu cầu từ IP này, vui lòng thử lại sau 15 phút",
  },
});

/**
 * Giới hạn chặt cho các endpoint xác thực nhạy cảm (/login, /register)
 * Chống tấn công dò mật khẩu (brute-force): tối đa 10 request / 15 phút / IP
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: skipIfDisabled,
  message: {
    success: false,
    message: "Thao tác đăng nhập/đăng ký quá nhiều lần, vui lòng thử lại sau 15 phút",
  },
});

module.exports = { apiLimiter, authLimiter };
