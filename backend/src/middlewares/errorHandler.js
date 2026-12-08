const errorHandler = (err, req, res, next) => {
  if (process.env.NODE_ENV !== "test") {
    console.error(`[${new Date().toISOString()}] ERROR:`, err);
  }

  // JSON body sai cú pháp (SyntaxError từ express.json)
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      success: false,
      message: "Dữ liệu JSON gửi lên không đúng định dạng",
    });
  }

  // Mongoose duplicate key error (VD: trùng email, slug, bookingCode)
  if (err.code === 11000) {
    const fields = Object.keys(err.keyPattern || {}).join(", ");
    return res.status(409).json({
      success: false,
      message: `Giá trị của trường (${fields}) đã tồn tại`,
    });
  }

  // Mongoose invalid ObjectId
  if (err.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: `ID không hợp lệ: ${err.value}`,
    });
  }

  // Mongoose schema validation error
  if (err.name === "ValidationError") {
    const errors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return res.status(422).json({
      success: false,
      message: "Dữ liệu không hợp lệ",
      errors,
    });
  }

  // Lỗi JWT phát sinh ngoài middleware authenticate (VD: /api/auth/refresh)
  if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
    return res.status(401).json({
      success: false,
      message:
        err.name === "TokenExpiredError"
          ? "Token đã hết hạn, vui lòng đăng nhập lại"
          : "Token không hợp lệ",
    });
  }

  const statusCode = err.statusCode || err.status || 500;
  return res.status(statusCode).json({
    success: false,
    message: err.message || "Lỗi hệ thống",
    ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
  });
};

module.exports = errorHandler;
