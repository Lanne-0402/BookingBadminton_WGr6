// @ts-check
const { body, param, query } = require("express-validator");
const { handleValidation } = require("../middlewares/validate");
const { isValidCalendarDate, isValidHourTime } = require("../utils/timeHelper");
const { BOOKING_STATUSES } = require("../utils/bookingStateMachine");

const VN_PHONE_RE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;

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

const validateCreateBookingBody = [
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
  body("customerName")
    .isString()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Tên người đặt phải từ 2 đến 100 ký tự"),
  body("customerPhone")
    .isString()
    .trim()
    .matches(VN_PHONE_RE)
    .withMessage("Số điện thoại VN không hợp lệ"),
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
  body("note")
    .optional()
    .isString()
    .trim()
    .isLength({ max: 300 })
    .withMessage("Ghi chú tối đa 300 ký tự"),
  body("holdId")
    .optional({ values: "falsy" })
    .isString()
    .trim()
    .notEmpty()
    .withMessage("holdId không hợp lệ"),
  handleValidation,
];

const validateMyBookingsQuery = [
  query("status")
    .optional({ values: "falsy" })
    .isIn([...BOOKING_STATUSES])
    .withMessage("Trạng thái lọc không hợp lệ"),
  query("page").optional().isInt({ min: 1 }).withMessage("page phải >= 1").toInt(),
  query("limit").optional().isInt({ min: 1, max: 50 }).withMessage("limit phải từ 1 đến 50").toInt(),
  handleValidation,
];

const validateBookingIdParam = [
  param("id").isMongoId().withMessage("ID đơn đặt không hợp lệ"),
  handleValidation,
];

const validateCancelBody = [
  param("id").isMongoId().withMessage("ID đơn đặt không hợp lệ"),
  body("cancelReason")
    .optional()
    .isString()
    .trim()
    .isLength({ max: 300 })
    .withMessage("Lý do hủy tối đa 300 ký tự"),
  handleValidation,
];

const validateAdminBookingsQuery = [
  query("q").optional().isString().trim().isLength({ max: 100 }).withMessage("Từ khóa tìm kiếm tối đa 100 ký tự"),
  query("status")
    .optional({ values: "falsy" })
    .isIn([...BOOKING_STATUSES])
    .withMessage("Trạng thái lọc không hợp lệ"),
  query("date")
    .optional({ values: "falsy" })
    .isString()
    .custom((val) => isValidCalendarDate(val))
    .withMessage("Ngày lọc phải đúng định dạng YYYY-MM-DD hợp lệ"),
  query("facilityId")
    .optional({ values: "falsy" })
    .isMongoId()
    .withMessage("facilityId không hợp lệ"),
  query("page").optional().isInt({ min: 1 }).withMessage("page phải >= 1").toInt(),
  query("limit").optional().isInt({ min: 1, max: 50 }).withMessage("limit phải từ 1 đến 50").toInt(),
  handleValidation,
];

const validateAdminUpdateStatusBody = [
  param("id").isMongoId().withMessage("ID đơn đặt không hợp lệ"),
  body("status")
    .isString()
    .isIn([...BOOKING_STATUSES])
    .withMessage("Trạng thái đích không hợp lệ"),
  body("cancelReason")
    .optional()
    .isString()
    .trim()
    .isLength({ max: 300 })
    .withMessage("Lý do hủy tối đa 300 ký tự"),
  handleValidation,
];

const validateSlotStreamQuery = [
  param("courtId").isMongoId().withMessage("courtId không hợp lệ"),
  query("date")
    .optional({ values: "falsy" })
    .isString()
    .custom((val) => isValidCalendarDate(val))
    .withMessage("Ngày phải đúng định dạng YYYY-MM-DD hợp lệ"),
  handleValidation,
];

const validatePayBookingBody = [
  param("id").isMongoId().withMessage("ID đơn đặt không hợp lệ"),
  body("paymentMethod")
    .optional()
    .isIn(["VIETQR", "CASH"])
    .withMessage("Phương thức thanh toán phải là VIETQR hoặc CASH"),
  handleValidation,
];

module.exports = {
  validateSlotsQuery,
  validateSlotStreamQuery,
  validateQuoteBody,
  validateHoldBody,
  validateHoldIdParam,
  validateCreateBookingBody,
  validateMyBookingsQuery,
  validateBookingIdParam,
  validateCancelBody,
  validatePayBookingBody,
  validateAdminBookingsQuery,
  validateAdminUpdateStatusBody,
};
