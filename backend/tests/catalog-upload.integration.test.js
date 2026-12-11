const { Writable } = require("node:stream");
const { v2: cloudinary } = require("cloudinary");
const request = require("supertest");
const app = require("../src/app");
const Court = require("../src/models/Court");
const { clearTestDB, connectTestDB, disconnectTestDB, seedCourtFixture } = require("./setup");

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aGz0AAAAASUVORK5CYII=",
  "base64"
);
const existingImage = "https://res.cloudinary.com/test-cloud/image/upload/existing.png";

function uploadStream(error, url) {
  return (_options, callback) => new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
    final(done) {
      callback(error, url ? { secure_url: url } : undefined);
      done();
    },
  });
}

function uploadRequest(courtId, adminToken) {
  return request(app).post(`/api/courts/${courtId}/images`).set("Authorization", `Bearer ${adminToken}`);
}

beforeAll(connectTestDB);
afterAll(disconnectTestDB);

describe("Court image upload", () => {
  beforeEach(() => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "test-cloud");
    vi.stubEnv("CLOUDINARY_API_KEY", "test-key");
    vi.stubEnv("CLOUDINARY_API_SECRET", "test-secret");
    vi.spyOn(cloudinary, "config").mockImplementation(() => ({}));
    vi.spyOn(cloudinary.uploader, "upload_stream").mockImplementation(() => {
      throw new Error("Unexpected Cloudinary upload in test");
    });
    vi.spyOn(cloudinary.uploader, "destroy").mockResolvedValue({ result: "ok" });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    await clearTestDB();
  });

  it("appends the uploaded URLs in request order and keeps existing images", async () => {
    const { court, adminToken } = await seedCourtFixture({ court: { images: [existingImage] } });
    const firstUrl = "https://res.cloudinary.com/test-cloud/image/upload/first.png";
    const secondUrl = "https://res.cloudinary.com/test-cloud/image/upload/second.png";
    cloudinary.uploader.upload_stream
      .mockImplementationOnce(uploadStream(null, firstUrl))
      .mockImplementationOnce(uploadStream(null, secondUrl));

    const response = await uploadRequest(court._id, adminToken)
      .attach("images", png, { filename: "first.png", contentType: "image/png" })
      .attach("images", png, { filename: "second.png", contentType: "image/png" })
      .expect(200);

    const images = [existingImage, firstUrl, secondUrl];
    expect(response.body.data.images).toEqual(images);
    expect((await Court.findById(court._id).lean()).images).toEqual(images);
    expect(cloudinary.uploader.upload_stream).toHaveBeenCalledTimes(2);
    expect(cloudinary.uploader.destroy).not.toHaveBeenCalled();
  });

  it("cleans up the batch and leaves MongoDB unchanged when the second upload fails", async () => {
    const { court, adminToken } = await seedCourtFixture({ court: { images: [existingImage] } });
    cloudinary.uploader.upload_stream
      .mockImplementationOnce(uploadStream(null, "https://res.cloudinary.com/test-cloud/image/upload/partial.png"))
      .mockImplementationOnce(uploadStream(new Error("Cloudinary is unavailable")));

    await uploadRequest(court._id, adminToken)
      .attach("images", png, { filename: "first.png", contentType: "image/png" })
      .attach("images", png, { filename: "second.png", contentType: "image/png" })
      .expect(502);

    expect((await Court.findById(court._id).lean()).images).toEqual([existingImage]);
    const uploadIds = cloudinary.uploader.upload_stream.mock.calls.map(([options]) => options.public_id);
    const removedIds = cloudinary.uploader.destroy.mock.calls.map(([publicId]) => publicId);
    expect(uploadIds).toHaveLength(2);
    expect(new Set(uploadIds).size).toBe(2);
    expect(removedIds).toEqual(uploadIds);
  });

  it("returns 415 when the content does not match the declared image type", async () => {
    const { court, adminToken } = await seedCourtFixture();

    await uploadRequest(court._id, adminToken)
      .attach("images", Buffer.from("plain text"), { filename: "invalid.png", contentType: "image/png" })
      .expect(415);

    expect(cloudinary.uploader.upload_stream).not.toHaveBeenCalled();
  });

  it("returns 413 before uploading when more than five images are submitted", async () => {
    const { court, adminToken } = await seedCourtFixture();
    const upload = uploadRequest(court._id, adminToken);
    for (let index = 0; index < 6; index += 1) {
      upload.attach("images", png, { filename: `court-${index}.png`, contentType: "image/png" });
    }

    await upload.expect(413);

    expect(cloudinary.uploader.upload_stream).not.toHaveBeenCalled();
  });
});
