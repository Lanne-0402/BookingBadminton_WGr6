// @ts-check
const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "tv3-e2e-access-secret";
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "tv3-e2e-refresh-secret";
process.env.SLOT_HOLD_ENABLED = "true";
process.env.CLIENT_URL = process.env.CLIENT_URL || "http://localhost:3055";
process.env.ALLOWED_ORIGINS =
  process.env.ALLOWED_ORIGINS || "http://localhost:3000,http://localhost:3055";

const PORT = Number(process.env.E2E_BACKEND_PORT || 5055);

const User = require("../src/models/User");
const Facility = require("../src/models/Facility");
const Court = require("../src/models/Court");
const Booking = require("../src/models/Booking");
const app = require("../src/app");

async function start() {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Booking.syncIndexes();

  const admin = await User.create({
    name: "Admin E2E",
    email: "admin-e2e@boobad.vn",
    password: "hashed-e2e-password",
    phone: "0901234567",
    role: "ADMIN",
  });

  const user = await User.create({
    name: "Người chơi E2E",
    email: "user-e2e@boobad.vn",
    password: "hashed-e2e-password",
    phone: "0912345678",
    role: "USER",
  });

  const facility = await Facility.create({
    name: "CLB Cầu Lông Phú Thọ",
    slug: "clb-cau-long-phu-tho-e2e",
    address: "219 Lý Thường Kiệt, Q.11",
    district: "Quận 11",
    city: "TP.HCM",
    phone: "02838651234",
    openTime: "05:00",
    closeTime: "23:00",
    amenities: ["Wifi", "Bãi giữ xe"],
    isActive: true,
  });

  const court = await Court.create({
    facilityId: facility._id,
    name: "Sân 1 - Thảm PVC",
    slug: "san-1-e2e",
    surfaceType: "THAM_PVC",
    pricePerHour: 80000,
    peakPricePerHour: 120000,
    status: "ACTIVE",
    isActive: true,
  });

  const demoCourtId = court._id.toString();
  const adminToken = jwt.sign(
    { id: admin._id.toString(), email: admin.email, role: admin.role },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: "2h" }
  );
  const userToken = jwt.sign(
    { id: user._id.toString(), email: user.email, role: user.role },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: "2h" }
  );

  const wrapper = express();
  wrapper.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
  wrapper.use(express.json());

  wrapper.use((req, _res, next) => {
    if (req.url.includes("demo-court-id")) {
      req.url = req.url.replace(/demo-court-id/g, demoCourtId);
    }
    if (req.body && req.body.courtId === "demo-court-id") {
      req.body.courtId = demoCourtId;
    }
    next();
  });

  wrapper.get("/api/health", (_req, res) => {
    res.json({ success: true, status: "ok" });
  });

  wrapper.get("/api/facilities", async (_req, res) => {
    const data = await Facility.find({ isActive: true }).lean();
    res.json({ success: true, data });
  });

  wrapper.get("/api/e2e/seed-tokens", (_req, res) => {
    res.json({
      success: true,
      data: {
        demoCourtId,
        admin: {
          user: {
            _id: admin._id.toString(),
            name: admin.name,
            email: admin.email,
            phone: admin.phone,
            role: admin.role,
          },
          accessToken: adminToken,
        },
        user: {
          user: {
            _id: user._id.toString(),
            name: user.name,
            email: user.email,
            phone: user.phone,
            role: user.role,
          },
          accessToken: userToken,
        },
      },
    });
  });

  // Use a fresh URL for server-side fetches each time the fixture database is recreated.
  wrapper.use("/__playwright/:runId", app);
  wrapper.use(app);

  const server = wrapper.listen(PORT, () => {
    console.log(`E2E_BACKEND_READY http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    server.close();
    await mongoose.disconnect();
    await mongod.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
