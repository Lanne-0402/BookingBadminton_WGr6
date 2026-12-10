const router = require("express").Router();
const authController = require("../controllers/authController");
const { authenticate } = require("../middlewares/auth");
const { authLimiter } = require("../middlewares/rateLimiter");
const {
  registerValidation,
  loginValidation,
  refreshValidation,
  updateMeValidation,
  changePasswordValidation,
} = require("../validators/authValidator");

/**
 * @swagger
 * tags:
 *   name: Auth
 *   description: Xác thực JWT thuần (Email + Password) và quản lý hồ sơ (TV1)
 */

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: Đăng ký tài khoản người chơi mới (bắt buộc SĐT chuẩn VN)
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, password, phone]
 *             properties:
 *               name: { type: string, example: "Nông Thị Hồng Lan" }
 *               email: { type: string, format: email, example: "lan@ptit.edu.vn" }
 *               password: { type: string, example: "Lan@1234" }
 *               phone: { type: string, example: "0912345678" }
 *     responses:
 *       201:
 *         description: Đăng ký thành công
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/AuthResponse" }
 *       409:
 *         description: Email đã tồn tại
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/ErrorResponse" }
 *       422:
 *         description: Dữ liệu không hợp lệ
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/ValidationErrorResponse" }
 */
router.post("/register", authLimiter, registerValidation, authController.register);

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Đăng nhập bằng email & password
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string, format: email, example: "admin@badminton.vn" }
 *               password: { type: string, example: "Admin@123" }
 *     responses:
 *       200:
 *         description: Trả về user, accessToken và refreshToken
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/AuthResponse" }
 *       401:
 *         description: Sai email hoặc mật khẩu
 */
router.post("/login", authLimiter, loginValidation, authController.login);

/**
 * @swagger
 * /api/auth/refresh:
 *   post:
 *     summary: Làm mới cặp Access/Refresh Token (Token Rotation)
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [refreshToken]
 *             properties:
 *               refreshToken: { type: string }
 *     responses:
 *       200:
 *         description: Cấp cặp token mới thành công
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/AuthTokens" }
 *       401:
 *         description: Refresh token không hợp lệ, đã hết hạn hoặc bị thu hồi
 */
router.post("/refresh", authLimiter, refreshValidation, authController.refresh);

/**
 * @swagger
 * /api/auth/logout:
 *   post:
 *     summary: Đăng xuất và thu hồi Refresh Token trong DB
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Đăng xuất thành công
 *       401:
 *         description: Chưa đăng nhập
 */
router.post("/logout", authenticate, authController.logout);

/**
 * @swagger
 * /api/auth/me:
 *   get:
 *     summary: Xem hồ sơ tài khoản hiện tại
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Thông tin tài khoản hiện tại
 *       401:
 *         description: Chưa đăng nhập hoặc token hết hạn
 */
router.get("/me", authenticate, authController.getMe);

/**
 * @swagger
 * /api/auth/me:
 *   put:
 *     summary: Cập nhật hồ sơ cá nhân (name, phone, avatar)
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name: { type: string, example: "Nông Thị Hồng Lan" }
 *               phone: { type: string, example: "0987654321" }
 *               avatar: { type: string, example: "https://res.cloudinary.com/demo/image/upload/avatar.jpg" }
 *     responses:
 *       200:
 *         description: Cập nhật thành công
 *       422:
 *         description: Dữ liệu không hợp lệ
 */
router.put("/me", authenticate, updateMeValidation, authController.updateMe);

/**
 * @swagger
 * /api/auth/change-password:
 *   patch:
 *     summary: Đổi mật khẩu và cấp lại cặp token mới
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [currentPassword, newPassword]
 *             properties:
 *               currentPassword: { type: string, example: "User@123" }
 *               newPassword: { type: string, example: "NewPass@456" }
 *     responses:
 *       200:
 *         description: Đổi mật khẩu thành công, trả về cặp token mới
 *       400:
 *         description: Mật khẩu hiện tại không chính xác
 *       422:
 *         description: Mật khẩu mới không hợp lệ hoặc trùng mật khẩu cũ
 */
router.patch(
  "/change-password",
  authenticate,
  changePasswordValidation,
  authController.changePassword
);

module.exports = router;
