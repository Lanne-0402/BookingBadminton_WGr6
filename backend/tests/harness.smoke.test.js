// @ts-check
const jwt = require("jsonwebtoken");
const {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
  signTestToken,
  seedCourtFixture,
} = require("./setup");
const { logEvent } = require("../src/utils/logger");

describe("TV3 backend test harness", () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it("connects to mongodb-memory-server and seeds fixture with valid JWT", async () => {
    const fixture = await seedCourtFixture();
    expect(fixture.facility._id).toBeDefined();
    expect(fixture.court.facilityId.toString()).toBe(fixture.facility._id.toString());

    const decoded = /** @type {{ id: string, role: string }} */ (
      jwt.verify(fixture.userToken, /** @type {string} */ (process.env.JWT_ACCESS_SECRET))
    );
    expect(decoded.id).toBe(fixture.user._id.toString());
    expect(decoded.role).toBe("USER");

    const customToken = signTestToken({ id: "u1", email: "a@b.c", role: "ADMIN" });
    const decodedCustom = /** @type {{ role: string }} */ (
      jwt.verify(customToken, /** @type {string} */ (process.env.JWT_ACCESS_SECRET))
    );
    expect(decodedCustom.role).toBe("ADMIN");
  });

  it("emits structured JSON logs to a custom sink", () => {
    /** @type {string[]} */
    const lines = [];
    logEvent("info", "harness.check", { ok: true }, (line) => lines.push(line));
    expect(lines).toHaveLength(1);
    const parsed = JSON.parse(lines[0]);
    expect(parsed.level).toBe("info");
    expect(parsed.event).toBe("harness.check");
    expect(parsed.ok).toBe(true);
  });
});
