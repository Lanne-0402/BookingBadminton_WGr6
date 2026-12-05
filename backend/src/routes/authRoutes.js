const router = require("express").Router();
const authController = require("../controllers/authController");
const { authenticate } = require("../middlewares/auth");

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
 *     summary: Đăng ký tài khoản mới
 *     tags: [Auth]
 *     responses:
 *       201:
 *         description: Đăng ký thành công
 *       409:
 *         description: Email đã tồn tại
 */
router.post("/register", authController.register);

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Đăng nhập bằng email & password
 *     tags: [Auth]
 *     responses:
 *       200:
 *         description: Trả về user, accessToken và refreshToken
 */
router.post("/login", authController.login);

router.post("/refresh", authController.refresh);
router.post("/logout", authenticate, authController.logout);
router.get("/me", authenticate, authController.getMe);
router.put("/me", authenticate, authController.updateMe);

module.exports = router;
