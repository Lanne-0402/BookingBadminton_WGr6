const jwt = require("jsonwebtoken");

/**
 * Middleware xác thực JWT Access Token (dùng chung cho TV1, TV2, TV3).
 * Hợp đồng: gắn req.user = { id, email, role } khi token hợp lệ.
 */
const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Chưa đăng nhập hoặc thiếu Bearer token",
    });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Token không được để trống",
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    req.user = {
      id: decoded.id,
      email: decoded.email,
      role: decoded.role,
    };
    return next();
  } catch (err) {
    const message =
      err.name === "TokenExpiredError"
        ? "Access token đã hết hạn, vui lòng làm mới phiên đăng nhập"
        : "Token không hợp lệ";

    return res.status(401).json({
      success: false,
      message,
    });
  }
};

/**
 * Middleware phân quyền theo vai trò (VD: authorize("ADMIN")).
 * Phải đặt sau middleware `authenticate`.
 */
const authorize = (...roles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Vui lòng đăng nhập để tiếp tục",
    });
  }

  if (!roles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: "Bạn không có quyền thực hiện thao tác này",
    });
  }

  return next();
};

module.exports = { authenticate, authorize };
