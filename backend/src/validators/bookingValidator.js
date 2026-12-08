// @ts-check
const { body, param, query } = require("express-validator");
const { handleValidation } = require("../middlewares/validate");
const { isValidCalendarDate, isValidHourTime } = require("../utils/timeHelper");

const validateSlotsQuery = [
  param("courtId").isMongoId().withMessage("courtId không hợp lệ"),
  query("date")
    .isString()
    .withMessage("Ngày là bắt buộc")
    .custom((val) => isValidCalendarDate(val))
    .withMessage("Ngày phải đúng định dạng YYYY-MM-DD hợp lệ"),
  handleValidation,
];

const validateQuoteBody = [
  body("courtId").isMongoId().withMessage("courtId không hợp lệ"),
  body("startTime")
    .isString()
    .custom((val) => isValidHourTime(val))
    .withMessage("Giờ bắt đầu phải có định dạng HH:00 (00:00–23:00)"),
  body("endTime")
    .isString()
    .custom((val) => isValidHourTime(val, { allow24: true }))
    .withMessage("Giờ kết thúc phải có định dạng HH:00"),
  body("racketCount")
    .optional()
    .isInt({ min: 0, max: 10 })
    .withMessage("Số lượng vợt thuê phải từ 0 đến 10")
    .toInt(),
  body("shuttlecockTubes")
    .optional()
    .isInt({ min: 0, max: 10 })
    .withMessage("Số ống cầu phải từ 0 đến 10")
    .toInt(),
  handleValidation,
];

const validateHoldBody = [
  body("courtId").isMongoId().withMessage("courtId không hợp lệ"),
  body("date")
    .isString()
    .custom((val) => isValidCalendarDate(val))
    .withMessage("Ngày phải đúng định dạng YYYY-MM-DD hợp lệ"),
  body("startTime")
    .isString()
    .custom((val) => isValidHourTime(val))
    .withMessage("Giờ bắt đầu phải có định dạng HH:00"),
  body("endTime")
    .isString()
    .custom((val) => isValidHourTime(val, { allow24: true }))
    .withMessage("Giờ kết thúc phải có định dạng HH:00"),
  handleValidation,
];

const validateHoldIdParam = [
  param("holdId")
    .isString()
    .trim()
    .notEmpty()
    .withMessage("holdId không hợp lệ"),
  handleValidation,
];

module.exports = {
  validateSlotsQuery,
  validateQuoteBody,
  validateHoldBody,
  validateHoldIdParam,
};
