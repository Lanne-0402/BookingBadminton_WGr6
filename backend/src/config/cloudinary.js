const { v2: cloudinary } = require("cloudinary");
const { randomUUID } = require("node:crypto");
const { catalogError } = require("../utils/catalog");

const requestTimeout = 15000;
const imageFormats = ["jpg", "jpeg", "png", "webp"];

const removeCourtImages = async (publicIds) => {
  const results = await Promise.allSettled(publicIds.map(async (publicId) =>
    cloudinary.uploader.destroy(publicId, { resource_type: "image", timeout: requestTimeout })
  ));
  for (const [index, result] of results.entries()) {
    if (result.status === "rejected") {
      console.error("Không dọn được ảnh tạm trên Cloudinary:", publicIds[index]);
    }
  }
};

const uploadCourtImage = (buffer, publicId) => new Promise((resolve, reject) => {
  const stream = cloudinary.uploader.upload_stream({
    resource_type: "image",
    public_id: publicId,
    overwrite: false,
    allowed_formats: imageFormats,
    timeout: requestTimeout,
  }, (error, result) => {
    if (error) return reject(error);
    if (typeof result?.secure_url !== "string" || !result.secure_url.startsWith("https://")) {
      return reject(new Error("Cloudinary không trả về URL ảnh HTTPS"));
    }
    return resolve(result.secure_url);
  });
  stream.on("error", reject);
  stream.end(buffer);
});

const uploadCourtImageBatch = async (courtId, files) => {
  const {
    CLOUDINARY_CLOUD_NAME: cloudName,
    CLOUDINARY_API_KEY: apiKey,
    CLOUDINARY_API_SECRET: apiSecret,
  } = process.env;
  if (!cloudName || !apiKey || !apiSecret) {
    throw catalogError(503, "Máy chủ chưa cấu hình Cloudinary");
  }
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });

  const urls = [];
  const publicIds = [];
  try {
    for (const { buffer } of files) {
      const publicId = `courts/${courtId}/${randomUUID()}`;
      publicIds.push(publicId);
      urls.push(await uploadCourtImage(buffer, publicId));
    }
    return { urls, publicIds };
  } catch (error) {
    await removeCourtImages(publicIds);
    if (error.http_code === 400) throw catalogError(422, "Cloudinary không đọc được ảnh");
    throw catalogError(502, "Không thể tải ảnh lên Cloudinary");
  }
};

module.exports = { uploadCourtImageBatch, removeCourtImages };
