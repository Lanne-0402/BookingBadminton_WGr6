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
  body("context.lastIntent")
    .optional()
    .isObject()
    .withMessage("context.lastIntent phải là đối tượng hợp lệ"),
  body("context.lastIntent.date")
    .optional({ values: "falsy" })
    .isString()
    .custom((val) => isValidCalendarDate(val))
    .withMessage("context.lastIntent.date không hợp lệ"),
  body("context.lastIntent.startTime")
    .optional({ values: "falsy" })
    .isString()
    .matches(/^\d{2}:00$/)
    .withMessage("context.lastIntent.startTime không hợp lệ"),
  body("context.lastIntent.durationHours")
    .optional({ values: "falsy" })
    .isInt({ min: 1, max: 4 })
    .withMessage("context.lastIntent.durationHours phải từ 1 đến 4"),
  body("context.lastIntent.keyword")
    .optional({ values: "falsy" })
    .isString()
    .isLength({ max: 80 })
    .withMessage("context.lastIntent.keyword tối đa 80 ký tự"),
  body("context.lastIntent.surfaceType")
    .optional({ values: "falsy" })
    .isIn(["THAM_PVC", "SAN_GO", "TIEU_CHUAN"])
    .withMessage("context.lastIntent.surfaceType không hợp lệ"),
  body("context.lastIntent.maxPrice")
    .optional({ values: "falsy" })
    .isInt({ min: 10000, max: 10000000 })
    .withMessage("context.lastIntent.maxPrice không hợp lệ"),
  body("context.lastIntent.racketCount")
    .optional({ values: "falsy" })
    .isInt({ min: 0, max: 10 })
    .withMessage("context.lastIntent.racketCount phải từ 0 đến 10"),
  body("context.lastIntent.shuttlecockTubes")
    .optional({ values: "falsy" })
    .isInt({ min: 0, max: 10 })
    .withMessage("context.lastIntent.shuttlecockTubes phải từ 0 đến 10"),
  handleValidation,
];

module.exports = {
  validateAiChatBody,
};
