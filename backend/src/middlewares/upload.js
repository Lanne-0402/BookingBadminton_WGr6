const multer = require("multer");
const { catalogError } = require("../utils/catalog");

const maxImages = 5;
const maxImageBytes = 5 * 1024 * 1024;
const imageSignatures = {
  "image/jpeg": (buffer) => buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
  "image/png": (buffer) => buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  "image/webp": (buffer) => buffer.toString("ascii", 0, 4) === "RIFF"
    && buffer.toString("ascii", 8, 12) === "WEBP",
};

const parseImages = multer({
  storage: multer.memoryStorage(),
  limits: { files: maxImages, fileSize: maxImageBytes, fields: 0, parts: maxImages + 1 },
  fileFilter: (req, file, callback) => {
    if (!Object.hasOwn(imageSignatures, file.mimetype)) {
      return callback(catalogError(415, "Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP"));
    }
    return callback(null, true);
  },
}).array("images", maxImages);

const receiveCourtImages = (req, res, next) => {
  if (!req.is("multipart/form-data")) return next(catalogError(415, "Cần gửi ảnh bằng multipart/form-data"));

  return parseImages(req, res, (error) => {
    if (error?.status) return next(error);
    if (["LIMIT_FILE_SIZE", "LIMIT_FILE_COUNT", "LIMIT_PART_COUNT"].includes(error?.code)) {
      return next(catalogError(413, "Mỗi yêu cầu nhận tối đa 5 ảnh, dưới 5 MiB mỗi ảnh"));
    }
    if (error || !req.files?.length) {
      return next(catalogError(422, "Gửi ít nhất một ảnh hợp lệ trong trường images"));
    }
    if (req.files.some(({ mimetype, buffer }) => !imageSignatures[mimetype](buffer))) {
      return next(catalogError(415, "Nội dung tệp không khớp định dạng ảnh"));
    }
    return next();
  });
};

module.exports = { receiveCourtImages };
