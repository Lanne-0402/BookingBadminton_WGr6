const bcrypt = require("bcryptjs");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  compareTokenHash,
} = require("../utils/tokenHelper");

const SALT_ROUNDS = 10;

const sanitizeUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  avatar: user.avatar,
  role: user.role,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

/**
 * Tạo cặp Access + Refresh Token mới và lưu hash SHA-256 của Refresh Token vào DB
 */
const issueTokens = async (user) => {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  await User.findByIdAndUpdate(user._id, {
    refreshToken: hashToken(refreshToken),
  });

  return { accessToken, refreshToken };
};

// POST /api/auth/register
const register = async (req, res) => {
  const { name, email, password, phone } = req.body;

  const existing = await User.findOne({ email });
  if (existing) {
    throw new AppError("Email này đã được đăng ký", 409);
  }

  const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

  // Luôn cố định role: "USER" để chống leo thang đặc quyền (Privilege Escalation)
  const user = await User.create({
    name,
    email,
    password: hashedPassword,
    phone,
    role: "USER",
  });

  const tokens = await issueTokens(user);

  res.status(201).json({
    success: true,
    message: "Đăng ký tài khoản thành công",
    data: {
      user: sanitizeUser(user),
      ...tokens,
    },
  });
};

// POST /api/auth/login
const login = async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select("+password");
  const isPasswordMatch = user ? await bcrypt.compare(password, user.password) : false;

  // Trả cùng 1 thông báo chung để tránh lộ email đã tồn tại hay chưa (User Enumeration)
  if (!user || !isPasswordMatch) {
    throw new AppError("Email hoặc mật khẩu không chính xác", 401);
  }

  const tokens = await issueTokens(user);

  res.json({
    success: true,
    message: "Đăng nhập thành công",
    data: {
      user: sanitizeUser(user),
      ...tokens,
    },
  });
};

// POST /api/auth/refresh (Refresh Token Rotation)
const refresh = async (req, res) => {
  const { refreshToken } = req.body;

  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (err) {
    throw new AppError(
      err.name === "TokenExpiredError"
        ? "Refresh token đã hết hạn, vui lòng đăng nhập lại"
        : "Refresh token không hợp lệ",
      401
    );
  }

  const user = await User.findById(decoded.id).select("+refreshToken");
  if (!user || !user.refreshToken) {
    throw new AppError("Phiên đăng nhập không tồn tại hoặc đã đăng xuất", 401);
  }

  // Nếu token gửi lên không khớp hash đang lưu -> nghi vấn bị dùng lại token cũ (Reuse Attack)
  // Xóa luôn refreshToken trong DB để buộc người dùng đăng nhập lại an toàn
  if (!compareTokenHash(refreshToken, user.refreshToken)) {
    await User.findByIdAndUpdate(user._id, { refreshToken: null });
    throw new AppError("Refresh token không hợp lệ hoặc đã bị thu hồi, vui lòng đăng nhập lại", 401);
  }

  const tokens = await issueTokens(user);

  res.json({
    success: true,
    message: "Làm mới phiên đăng nhập thành công",
    data: tokens,
  });
};

// POST /api/auth/logout
const logout = async (req, res) => {
  await User.findByIdAndUpdate(req.user.id, { refreshToken: null });

  res.json({
    success: true,
    message: "Đăng xuất thành công",
  });
};

// GET /api/auth/me
const getMe = async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) {
    throw new AppError("Không tìm thấy tài khoản", 404);
  }

  res.json({
    success: true,
    data: sanitizeUser(user),
  });
};

// PUT /api/auth/me
const updateMe = async (req, res) => {
  // Whitelist các trường cho phép sửa để chống Mass Assignment (không cho sửa role, email, password)
  const allowedUpdates = {};
  if (req.body.name !== undefined) allowedUpdates.name = req.body.name;
  if (req.body.phone !== undefined) allowedUpdates.phone = req.body.phone;
  if (req.body.avatar !== undefined) allowedUpdates.avatar = req.body.avatar;

  if (Object.keys(allowedUpdates).length === 0) {
    throw new AppError("Vui lòng cung cấp ít nhất một thông tin cần cập nhật (name, phone, avatar)", 400);
  }

  const user = await User.findByIdAndUpdate(req.user.id, allowedUpdates, {
    new: true,
    runValidators: true,
  });

  if (!user) {
    throw new AppError("Không tìm thấy tài khoản", 404);
  }

  res.json({
    success: true,
    message: "Cập nhật hồ sơ thành công",
    data: sanitizeUser(user),
  });
};

// PATCH /api/auth/change-password
const changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user.id).select("+password");
  if (!user) {
    throw new AppError("Không tìm thấy tài khoản", 404);
  }

  const isCurrentValid = await bcrypt.compare(currentPassword, user.password);
  if (!isCurrentValid) {
    throw new AppError("Mật khẩu hiện tại không chính xác", 400);
  }

  user.password = await bcrypt.hash(newPassword, SALT_ROUNDS);
  await user.save();

  // Xoay vòng token mới sau khi đổi mật khẩu để vô hiệu hóa các phiên đăng nhập cũ
  const tokens = await issueTokens(user);

  res.json({
    success: true,
    message: "Đổi mật khẩu thành công",
    data: tokens,
  });
};

module.exports = {
  register,
  login,
  refresh,
  logout,
  getMe,
  updateMe,
  changePassword,
};
