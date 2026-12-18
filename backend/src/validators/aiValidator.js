// @ts-check
const { body } = require("express-validator");
const { handleValidation } = require("../middlewares/validate");
const { isValidCalendarDate } = require("../utils/timeHelper");

const validateAiChatBody = [
  body("message")
    .isString()
    .withMessage("Nội dung câu hỏi phải là chuỗi văn bản")
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage("Câu hỏi phải dài từ 1 đến 500 ký tự"),
  body("history")
    .optional()
    .isArray({ max: 6 })
    .withMessage("Lịch sử hội thoại tối đa 6 lượt"),
  body("history.*")
    .isObject()
    .withMessage("Mỗi lượt hội thoại phải là đối tượng hợp lệ"),
  body("history.*.role")
    .isIn(["user", "assistant"])
    .withMessage("Vai trò hội thoại chỉ nhận user hoặc assistant"),
  body("history.*.content")
    .isString()
    .withMessage("Nội dung hội thoại phải là chuỗi")
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage("Mỗi lượt hội thoại phải dài 1–500 ký tự"),
  body("context")
    .optional()
    .isObject()
    .withMessage("context phải là đối tượng hợp lệ"),
  body("context.courtId")
    .optional({ values: "falsy" })
    .isMongoId()
    .withMessage("context.courtId không hợp lệ"),
  body("context.date")
    .optional({ values: "falsy" })
    .isString()
    .custom((val) => isValidCalendarDate(val))
    .withMessage("context.date phải đúng định dạng YYYY-MM-DD"),
  handleValidation,
];

module.exports = {
  validateAiChatBody,
};
