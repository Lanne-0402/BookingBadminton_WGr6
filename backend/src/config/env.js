/**
 * Kiểm tra các biến môi trường bắt buộc ngay khi server khởi động (Fail-fast).
 * Hỗ trợ cả MONGODB_URI và MONGO_URI để đồng bộ giữa các thành viên.
 */
const getMongoUri = () => process.env.MONGODB_URI || process.env.MONGO_URI;

const validateEnv = () => {
  const missing = [];

  if (!getMongoUri()) missing.push("MONGODB_URI (hoặc MONGO_URI)");
  if (!process.env.JWT_ACCESS_SECRET) missing.push("JWT_ACCESS_SECRET");
  if (!process.env.JWT_REFRESH_SECRET) missing.push("JWT_REFRESH_SECRET");

  if (missing.length > 0) {
    throw new Error(
      `Thiếu biến môi trường bắt buộc trong file .env: ${missing.join(", ")}`
    );
  }
};

module.exports = { getMongoUri, validateEnv };
