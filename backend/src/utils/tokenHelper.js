const crypto = require("crypto");
const jwt = require("jsonwebtoken");

/**
 * Ký Access Token (thời hạn ngắn, mặc định 15m) chứa payload tối giản cho req.user
 */
const signAccessToken = (user) =>
  jwt.sign(
    {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
    },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: process.env.JWT_ACCESS_EXPIRES || "15m" }
  );

/**
 * Ký Refresh Token (thời hạn dài, mặc định 7d) + jti ngẫu nhiên để đảm bảo mỗi lần xoay vòng tạo ra token mới hoàn toàn
 */
const signRefreshToken = (user) =>
  jwt.sign(
    {
      id: user._id.toString(),
      jti: crypto.randomBytes(16).toString("hex"),
    },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES || "7d" }
  );

const verifyRefreshToken = (token) =>
  jwt.verify(token, process.env.JWT_REFRESH_SECRET);

/**
 * Băm Refresh Token bằng SHA-256 trước khi lưu vào MongoDB.
 * Dùng SHA-256 thay vì bcrypt vì JWT dài > 72 bytes và đã có entropy cao.
 */
const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

const compareTokenHash = (rawToken, storedHash) => {
  if (!rawToken || !storedHash) return false;
  const candidate = Buffer.from(hashToken(rawToken), "hex");
  const expected = Buffer.from(storedHash, "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
};

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  compareTokenHash,
};
