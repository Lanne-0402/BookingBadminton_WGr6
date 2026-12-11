const { isObjectIdOrHexString } = require("mongoose");
const { authenticate, authorize } = require("./auth");
const { catalogError } = require("../utils/catalog");

const requireAdmin = authorize("ADMIN");
const adminOnly = [authenticate, requireAdmin];

const allowInactiveCatalog = (req, res, next) => {
  const { includeInactive } = req.query;
  if (includeInactive === undefined || includeInactive === "false") return next();
  if (includeInactive !== "true") {
    return res.status(422).json({
      success: false,
      message: "Dữ liệu không hợp lệ",
      errors: [{ field: "includeInactive", message: "Giá trị phải là true hoặc false" }],
    });
  }

  return authenticate(req, res, (error) => {
    if (error) return next(error);

    return requireAdmin(req, res, (authorizationError) => {
      if (authorizationError) return next(authorizationError);

      res.locals.includeInactive = true;
      return next();
    });
  });
};

const validateCatalogId = (req, res, next) => {
  if (!isObjectIdOrHexString(req.params.id)) {
    return next(catalogError(400, "ID không hợp lệ"));
  }
  return next();
};

const fieldValidators = {
  string: (value) => typeof value === "string",
  number: (value) => Number.isFinite(value),
  id: (value) => typeof value === "string" && isObjectIdOrHexString(value),
  strings: (value) => Array.isArray(value) && value.every(
    (item) => typeof item === "string" && item.trim().length > 0
  ),
};

const validateCatalogBody = (fields, required = []) => (req, res, next) => {
  const { body } = req;
  const errors = [];

  if (!body || Array.isArray(body) || typeof body !== "object" || !Object.keys(body).length) {
    errors.push({ field: "body", message: "Cần gửi dữ liệu cần ghi" });
  } else {
    for (const field of required) {
      if (!Object.hasOwn(body, field)) errors.push({ field, message: "Trường bắt buộc" });
    }
    for (const [field, value] of Object.entries(body)) {
      if (!Object.hasOwn(fields, field)) {
        errors.push({ field, message: "Không thể ghi trường này" });
      } else if (!fieldValidators[fields[field]](value)) {
        errors.push({ field, message: "Giá trị không hợp lệ" });
      }
    }
  }

  if (errors.length) {
    return res.status(422).json({ success: false, message: "Dữ liệu không hợp lệ", errors });
  }
  return next();
};

// Một tiến trình Express xử lý tuần tự các thay đổi có ràng buộc giữa cơ sở và sân.
let pendingWrite = Promise.resolve();
const serializeCatalogWrite = (handler) => (req, res, next) => {
  const operation = pendingWrite.then(() => handler(req, res));
  pendingWrite = operation.catch(() => {});
  return operation.catch(next);
};

module.exports = {
  adminOnly, allowInactiveCatalog, validateCatalogId, validateCatalogBody, serializeCatalogWrite,
};
