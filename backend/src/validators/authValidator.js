const { body } = require("express-validator");
const { handleValidation } = require("../middlewares/validate");

// Định dạng số điện thoại di động Việt Nam (10 số, đầu 03/05/07/08/09 hoặc +84)
const VN_PHONE_REGEX = /^(0|\+84)[35789]\d{8}$/;
// Mật khẩu mạnh cơ bản: >= 6 ký tự, có ít nhất 1 chữ cái và 1 chữ số
const PASSWORD_STRENGTH_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{6,}$/;

const registerValidation = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Họ tên không được để trống")
    .isLength({ min: 2, max: 100 })
    .withMessage("Họ tên phải từ 2 đến 100 ký tự"),
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email không được để trống")
    .isEmail()
    .withMessage("Email không đúng định dạng")
    .normalizeEmail(),
  body("password")
    .notEmpty()
    .withMessage("Mật khẩu không được để trống")
    .matches(PASSWORD_STRENGTH_REGEX)
    .withMessage("Mật khẩu tối thiểu 6 ký tự, gồm ít nhất 1 chữ cái và 1 chữ số"),
  body("phone")
    .trim()
    .notEmpty()
    .withMessage("Số điện thoại không được để trống để chủ sân liên hệ xác nhận")
    .matches(VN_PHONE_REGEX)
    .withMessage("Số điện thoại Việt Nam không hợp lệ (VD: 0912345678 hoặc +84912345678)"),
  handleValidation,
];

const loginValidation = [
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email không được để trống")
    .isEmail()
    .withMessage("Email không đúng định dạng")
    .normalizeEmail(),
  body("password").notEmpty().withMessage("Mật khẩu không được để trống"),
  handleValidation,
];

const refreshValidation = [
  body("refreshToken")
    .trim()
    .notEmpty()
    .withMessage("refreshToken không được để trống"),
  handleValidation,
];

const updateMeValidation = [
  body("name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Họ tên phải từ 2 đến 100 ký tự"),
  body("phone")
    .optional()
    .trim()
    .matches(VN_PHONE_REGEX)
    .withMessage("Số điện thoại Việt Nam không hợp lệ (VD: 0912345678)"),
  body("avatar")
    .optional({ values: "falsy" })
    .trim()
    .isURL({ protocols: ["http", "https"], require_protocol: true })
    .withMessage("Avatar phải là đường dẫn URL hợp lệ (http/https)"),
  handleValidation,
];

const changePasswordValidation = [
  body("currentPassword")
    .notEmpty()
    .withMessage("Mật khẩu hiện tại không được để trống"),
  body("newPassword")
    .notEmpty()
    .withMessage("Mật khẩu mới không được để trống")
    .matches(PASSWORD_STRENGTH_REGEX)
    .withMessage("Mật khẩu mới tối thiểu 6 ký tự, gồm ít nhất 1 chữ cái và 1 chữ số")
    .custom((value, { req }) => {
      if (value === req.body.currentPassword) {
        throw new Error("Mật khẩu mới không được trùng với mật khẩu hiện tại");
      }
      return true;
    }),
  handleValidation,
];

module.exports = {
  VN_PHONE_REGEX,
  registerValidation,
  loginValidation,
  refreshValidation,
  updateMeValidation,
  changePasswordValidation,
};
