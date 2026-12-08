/**
 * Class lỗi nghiệp vụ chuẩn dùng chung cho cả 3 thành viên (TV1, TV2, TV3).
 * Với Express 5, chỉ cần `throw new AppError("Thông báo lỗi", 409)` trong async controller,
 * Express sẽ tự động chuyển lỗi xuống errorHandler mà không cần viết try/catch.
 */
class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
