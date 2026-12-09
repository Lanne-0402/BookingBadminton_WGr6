process.env.NODE_ENV = "test";
process.env.DISABLE_RATE_LIMIT = "true";

require("dotenv").config();

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");

const app = require("../app");
const { connectDB, disconnectDB } = require("../config/db");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  compareTokenHash,
} = require("../utils/tokenHelper");

let server;
let baseUrl;
const testEmail = `test.auth.${Date.now()}@ptit.edu.vn`;
const initialPassword = "TestUser123";
const updatedPassword = "NewPassword456";

const request = async (path, options = {}) => {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const body = await res.json();
  return { status: res.status, body };
};

describe("TV1 Backend — Core Config, Middlewares & JWT Auth API", () => {
  before(async () => {
    await connectDB();
    server = app.listen(0);
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await User.deleteMany({ email: testEmail });
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDB();
  });

  it("Unit: tokenHelper & AppError hoạt động chính xác", () => {
    const fakeUser = { _id: "6755a1b2c3d4e5f6a7b8c9d0", email: "a@b.com", role: "USER" };
    const access = signAccessToken(fakeUser);
    const refresh = signRefreshToken(fakeUser);

    assert.equal(verifyRefreshToken(refresh).id, fakeUser._id);
    const hashed = hashToken(refresh);
    assert.equal(hashed.length, 64);
    assert.equal(compareTokenHash(refresh, hashed), true);
    assert.equal(compareTokenHash(`${refresh}tampered`, hashed), false);

    const err = new AppError("Xung đột dữ liệu", 409);
    assert.equal(err.statusCode, 409);
    assert.equal(err.isOperational, true);
    assert.ok(access.split(".").length === 3);
  });

  it("Health & Swagger: /api/health trả trạng thái DB và /api-docs.json đủ 6 đường dẫn Auth", async () => {
    const health = await request("/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.body.success, true);
    assert.equal(health.body.database, "connected");

    const docs = await request("/api-docs.json");
    assert.equal(docs.status, 200);
    const paths = Object.keys(docs.body.paths || {});
    for (const p of [
      "/api/auth/register",
      "/api/auth/login",
      "/api/auth/refresh",
      "/api/auth/logout",
      "/api/auth/me",
      "/api/auth/change-password",
    ]) {
      assert.ok(paths.includes(p), `Thiếu tài liệu Swagger cho ${p}`);
    }
  });

  it("Auth Full Flow: register, duplicate 409, login, /me, updateMe, changePassword, refresh rotation, logout, authorize", async () => {
    // 1. Register thiếu / sai SĐT VN -> 422
    const badPhone = await request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Test Player",
        email: testEmail,
        password: initialPassword,
        phone: "12345",
      }),
    });
    assert.equal(badPhone.status, 422);
    assert.equal(badPhone.body.success, false);
    assert.ok(Array.isArray(badPhone.body.errors));

    // 2. Register hợp lệ (cố truyền role ADMIN nhưng phải bị ép thành USER) -> 201
    const reg = await request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Nông Thị Hồng Lan Test",
        email: testEmail,
        password: initialPassword,
        phone: "0912345678",
        role: "ADMIN",
      }),
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.body.success, true);
    assert.equal(reg.body.data.user.role, "USER");
    assert.equal(reg.body.data.user.password, undefined);
    assert.equal(reg.body.data.user.refreshToken, undefined);
    assert.ok(reg.body.data.accessToken);
    assert.ok(reg.body.data.refreshToken);

    // 3. Register trùng email -> 409
    const dup = await request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Duplicate User",
        email: testEmail,
        password: initialPassword,
        phone: "0912345678",
      }),
    });
    assert.equal(dup.status, 409);

    // 4. Login sai mật khẩu -> 401
    const badLogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: testEmail, password: "WrongPassword99" }),
    });
    assert.equal(badLogin.status, 401);

    // 5. Login đúng -> 200
    const loginRes = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: testEmail, password: initialPassword }),
    });
    assert.equal(loginRes.status, 200);
    let { accessToken, refreshToken } = loginRes.body.data;

    // 6. authenticate: không token -> 401; token hết hạn -> 401
    const noToken = await request("/api/auth/me");
    assert.equal(noToken.status, 401);

    const expiredToken = jwt.sign(
      { id: loginRes.body.data.user._id, email: testEmail, role: "USER" },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: "-1s" }
    );
    const expiredRes = await request("/api/auth/me", {
      headers: { Authorization: `Bearer ${expiredToken}` },
    });
    assert.equal(expiredRes.status, 401);
    assert.match(expiredRes.body.message, /hết hạn/i);

    // 7. GET /api/auth/me hợp lệ -> 200
    const meRes = await request("/api/auth/me", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.email, testEmail);

    // 8. authorize("ADMIN"): USER bị chặn 403; ADMIN vượt qua middleware và nhận 200 từ stats/overview
    const userOnAdmin = await request("/api/stats/overview", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.equal(userOnAdmin.status, 403);

    const adminToken = jwt.sign(
      { id: loginRes.body.data.user._id, email: "admin@badminton.vn", role: "ADMIN" },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: "5m" }
    );
    const adminAllowed = await request("/api/stats/overview", {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminAllowed.status, 200);

    // 9. PUT /api/auth/me (cố truyền role: ADMIN phải bị bỏ qua) -> 200
    const updateRes = await request("/api/auth/me", {
      method: "PUT",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        name: "Lan Updated",
        phone: "0987654321",
        role: "ADMIN",
      }),
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data.name, "Lan Updated");
    assert.equal(updateRes.body.data.phone, "0987654321");
    assert.equal(updateRes.body.data.role, "USER");

    // 10. PATCH /api/auth/change-password
    const wrongCurrent = await request("/api/auth/change-password", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        currentPassword: "WrongCurrent1",
        newPassword: updatedPassword,
      }),
    });
    assert.equal(wrongCurrent.status, 400);

    const changeRes = await request("/api/auth/change-password", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        currentPassword: initialPassword,
        newPassword: updatedPassword,
      }),
    });
    assert.equal(changeRes.status, 200);
    accessToken = changeRes.body.data.accessToken;
    refreshToken = changeRes.body.data.refreshToken;

    // Login mật khẩu cũ bị 401, mật khẩu mới 200
    const oldPassLogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: testEmail, password: initialPassword }),
    });
    assert.equal(oldPassLogin.status, 401);

    // 11. Refresh Token Rotation & Reuse Attack detection
    const oldRefreshToken = refreshToken;
    const rotateRes = await request("/api/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken: oldRefreshToken }),
    });
    assert.equal(rotateRes.status, 200);
    assert.notEqual(rotateRes.body.data.refreshToken, oldRefreshToken);

    // Cố dùng lại refreshToken cũ -> bị chặn 401 và thu hồi luôn phiên
    const reuseRes = await request("/api/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken: oldRefreshToken }),
    });
    assert.equal(reuseRes.status, 401);

    // 12. Login lại rồi Logout -> refresh sau logout bị 401
    const relogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: testEmail, password: updatedPassword }),
    });
    assert.equal(relogin.status, 200);

    const logoutRes = await request("/api/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${relogin.body.data.accessToken}` },
    });
    assert.equal(logoutRes.status, 200);

    const refreshAfterLogout = await request("/api/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken: relogin.body.data.refreshToken }),
    });
    assert.equal(refreshAfterLogout.status, 401);
  });
});
