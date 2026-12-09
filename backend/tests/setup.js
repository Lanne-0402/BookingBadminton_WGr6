// @ts-check
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const User = require("../src/models/User");
const Facility = require("../src/models/Facility");
const Court = require("../src/models/Court");
const Booking = require("../src/models/Booking");

const TEST_JWT_SECRET = "test-access-secret-32-chars-minimum";

/** @type {MongoMemoryServer | null} */
let mongoServer = null;

/**
 * Boot an in-memory MongoDB instance and connect Mongoose.
 */
const connectTestDB = async () => {
  process.env.NODE_ENV = "test";
  process.env.JWT_ACCESS_SECRET = TEST_JWT_SECRET;

  if (!mongoServer) {
    mongoServer = await MongoMemoryServer.create();
  }

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(mongoServer.getUri());
  }

  await Booking.syncIndexes();
};

/**
 * Remove all documents from every collection between test cases.
 */
const clearTestDB = async () => {
  const { collections } = mongoose.connection;
  await Promise.all(
    Object.values(collections).map((collection) => collection.deleteMany({}))
  );
};

/**
 * Disconnect Mongoose and stop the in-memory MongoDB server.
 */
const disconnectTestDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongoServer) {
    await mongoServer.stop();
    mongoServer = null;
  }
};

/**
 * Sign a test JWT access token matching middlewares/auth.js contract.
 * @param {{ id: string, email: string, role: "USER" | "ADMIN" }} payload
 * @returns {string}
 */
const signTestToken = (payload) =>
  jwt.sign(payload, process.env.JWT_ACCESS_SECRET || TEST_JWT_SECRET, {
    expiresIn: "1h",
  });

/**
 * Seed a reusable facility + court + user + admin fixture for integration tests.
 * @param {{ facility?: Record<string, unknown>, court?: Record<string, unknown> }} [overrides]
 */
const seedCourtFixture = async (overrides = {}) => {
  const suffix = Math.random().toString(36).slice(2, 8);

  const [user, admin] = await User.create([
    {
      name: "Nguyen Van An",
      email: `user-${suffix}@ptit.edu.vn`,
      password: "hashed-password-placeholder",
      phone: "0912345678",
      role: "USER",
    },
    {
      name: "Admin Test",
      email: `admin-${suffix}@badminton.vn`,
      password: "hashed-password-placeholder",
      phone: "0901000001",
      role: "ADMIN",
    },
  ]);

  const facility = await Facility.create({
    name: `Thu Duc Arena ${suffix}`,
    slug: `thu-duc-arena-${suffix}`,
    district: "TP. Thu Duc",
    address: "97 Man Thien, TP. Thu Duc",
    openTime: "05:00",
    closeTime: "23:00",
    amenities: ["Wifi", "Giu xe"],
    isActive: true,
    ...overrides.facility,
  });

  const court = await Court.create({
    name: `San 01 ${suffix}`,
    slug: `san-01-${suffix}`,
    facilityId: facility._id,
    surfaceType: "THAM_PVC",
    pricePerHour: 80000,
    peakPricePerHour: 120000,
    status: "ACTIVE",
    isActive: true,
    ...overrides.court,
  });

  return {
    facility,
    court,
    user,
    admin,
    userToken: signTestToken({
      id: user._id.toString(),
      email: user.email,
      role: "USER",
    }),
    adminToken: signTestToken({
      id: admin._id.toString(),
      email: admin.email,
      role: "ADMIN",
    }),
  };
};

module.exports = {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
  signTestToken,
  seedCourtFixture,
};
