const request = require("supertest");
const app = require("../src/app");
const Booking = require("../src/models/Booking");
const { addDaysVN, getTodayDateVN } = require("../src/utils/timeHelper");
const { clearTestDB, connectTestDB, disconnectTestDB, seedCourtFixture } = require("./setup");

beforeAll(connectTestDB);
afterEach(clearTestDB);
afterAll(disconnectTestDB);

describe("Court catalog query validation on Express 5", () => {

  it("passes normalized filters and numeric pagination to the catalog query", async () => {
    const { court, facility } = await seedCourtFixture({ court: { pricePerHour: 80000 } });
    const filters = new URLSearchParams({
      facility: String(facility._id),
      district: " " + facility.district + " ",
      minPrice: "79000",
      maxPrice: "81000",
      sortBy: "price",
      limit: "1",
      page: "1",
    });
    filters.append("amenities", " Wifi ");
    filters.append("amenities", "Giu xe");

    const first = await request(app).get("/api/courts?" + filters);
    expect(first.status).toBe(200);
    expect(first.body.pagination).toEqual({ page: 1, limit: 1, total: 1, totalPages: 1 });
    expect(first.body.data.map(({ _id }) => _id)).toEqual([String(court._id)]);

    filters.set("page", "2");
    const second = await request(app).get("/api/courts?" + filters);
    expect(second.status).toBe(200);
    expect(second.body.pagination.page).toBe(2);
    expect(second.body.data).toEqual([]);
  });

  it("rejects a maximum price below the minimum price", async () => {
    const response = await request(app).get("/api/courts?minPrice=90000&maxPrice=80000");
    expect(response.status).toBe(422);
    expect(response.body.errors).toEqual([expect.objectContaining({ field: "maxPrice" })]);
  });
});

describe("Facility administration", () => {
  it("creates, reads, edits and hides a facility through the Admin API", async () => {
    const { adminToken } = await seedCourtFixture();
    const api = request(app);
    const auth = { Authorization: "Bearer " + adminToken };

    const created = await api.post("/api/facilities").set(auth).send({
      name: "Riverside Arena",
      district: "Quận 7",
      address: "22 Riverside",
      amenities: ["Wifi"],
    }).expect(201);
    const { _id, slug } = created.body.data;
    expect(slug).toBe("riverside-arena");

    const detailUrl = "/api/facilities/" + slug;
    const writeUrl = "/api/facilities/" + _id;
    const detail = await api.get(detailUrl).expect(200);
    expect(detail.body.data).toMatchObject({ _id, address: "22 Riverside", courts: [] });

    const updated = await api.put(writeUrl).set(auth).send({
      name: "Riverside Badminton",
      amenities: ["Wifi", "Giữ xe"],
      closeTime: "22:00",
    }).expect(200);
    expect(updated.body.data).toMatchObject({
      _id,
      slug,
      name: "Riverside Badminton",
      address: "22 Riverside",
      amenities: ["Wifi", "Giữ xe"],
      closeTime: "22:00",
    });

    const hidden = await api.delete(writeUrl).set(auth).expect(200);
    expect(hidden.body.data).toMatchObject({ _id, isActive: false });
    await api.get(detailUrl).expect(404);
  });
});

describe("Court administration", () => {
  it("creates, reads, updates and hides a court through the Admin API", async () => {
    const { facility, adminToken } = await seedCourtFixture();
    const api = request(app);
    const auth = { Authorization: "Bearer " + adminToken };
    const facilityId = String(facility._id);

    const created = await api.post("/api/courts").set(auth).send({
      name: "Court B",
      facilityId,
      surfaceType: "SAN_GO",
      pricePerHour: 85000,
      peakPricePerHour: 120000,
    }).expect(201);
    const { _id, slug } = created.body.data;
    expect(created.body.data).toMatchObject({ facilityId, status: "ACTIVE", isActive: true });

    const detailUrl = "/api/courts/" + slug;
    const writeUrl = "/api/courts/" + _id;
    const detail = await api.get(detailUrl).expect(200);
    expect(detail.body.data).toMatchObject({
      _id,
      surfaceType: "SAN_GO",
      facilityId: { _id: facilityId, name: facility.name },
    });

    const updated = await api.put(writeUrl).set(auth).send({
      pricePerHour: 90000,
      status: "MAINTENANCE",
    }).expect(200);
    expect(updated.body.data).toMatchObject({
      _id, slug, pricePerHour: 90000, peakPricePerHour: 120000, status: "MAINTENANCE",
    });

    const hidden = await api.delete(writeUrl).set(auth).expect(200);
    expect(hidden.body.data).toMatchObject({ _id, isActive: false });
    await api.get(detailUrl).expect(404);
  });
});

describe("Facility deletion conflict", () => {
  it("returns 409 while a visible court remains, even if it is under maintenance", async () => {
    const { facility, court, adminToken } = await seedCourtFixture({ court: { status: "MAINTENANCE" } });
    const api = request(app);
    const response = await api.delete("/api/facilities/" + facility._id)
      .set("Authorization", "Bearer " + adminToken).expect(409);
    expect(response.body).toMatchObject({
      success: false,
      message: "Cơ sở vẫn còn sân chưa ẩn",
    });

    const detail = await api.get("/api/facilities/" + facility.slug).expect(200);
    expect(detail.body.data.courts).toEqual([
      expect.objectContaining({ _id: String(court._id), status: "MAINTENANCE", isActive: true }),
    ]);
  });
});

describe("Court deletion conflict", () => {
  it.each(["PENDING", "CONFIRMED", "CANCELLED"])(
    "applies the deletion rule for a %s booking tomorrow",
    async (status) => {
      const { court, facility, user, adminToken } = await seedCourtFixture();
      const booking = await Booking.create({
        userId: user._id,
        courtId: court._id,
        facilityId: facility._id,
        customerName: user.name,
        customerPhone: user.phone,
        date: addDaysVN(getTodayDateVN(), 1),
        startTime: "09:00",
        endTime: "10:00",
        durationHours: 1,
        courtPrice: court.pricePerHour,
        totalPrice: court.pricePerHour,
        status,
      });
      const blocked = status !== "CANCELLED";
      const api = request(app);
      const result = await api.delete("/api/courts/" + court._id)
        .set("Authorization", "Bearer " + adminToken).expect(blocked ? 409 : 200);

      if (blocked) {
        expect(result.body).toMatchObject({
          success: false,
          message: "Sân còn đơn đang chơi hoặc sắp tới",
        });
      } else {
        expect(result.body.data.isActive).toBe(false);
      }
      await api.get("/api/courts/" + court.slug).expect(blocked ? 200 : 404);
      expect(await Booking.exists({ _id: booking._id })).not.toBeNull();
    }
  );
});

describe("Reading hidden catalog records", () => {
  it("returns 401 for guests and 403 for users on all four Admin reads", async () => {
    const { court, facility, userToken } = await seedCourtFixture({
      facility: { isActive: false },
      court: { isActive: false },
    });
    const paths = [
      "/api/facilities",
      "/api/facilities/" + facility.slug,
      "/api/courts",
      "/api/courts/" + court.slug,
    ];

    for (const path of paths) {
      await request(app).get(path).query({ includeInactive: true }).expect(401);
      await request(app).get(path).query({ includeInactive: true })
        .set("Authorization", "Bearer " + userToken).expect(403);
    }
  });

  it("exposes hidden records to Admin only when explicitly requested", async () => {
    const { court, facility, adminToken } = await seedCourtFixture({
      facility: { isActive: false },
      court: { isActive: false },
    });
    const api = request(app);
    const auth = { Authorization: "Bearer " + adminToken };

    for (const [listUrl, item] of [["/api/facilities", facility], ["/api/courts", court]]) {
      const slugUrl = listUrl + "/" + item.slug;
      const standard = await api.get(listUrl).set(auth).query({ includeInactive: false }).expect(200);
      expect(standard.body.data).toEqual([]);
      await api.get(slugUrl).expect(404);

      const hiddenList = await api.get(listUrl).set(auth).query({ includeInactive: true }).expect(200);
      expect(hiddenList.body.data).toEqual([
        expect.objectContaining({ _id: String(item._id), isActive: false }),
      ]);
      const hiddenItem = await api.get(slugUrl).set(auth).query({ includeInactive: true }).expect(200);
      expect(hiddenItem.body.data).toMatchObject({ _id: String(item._id), isActive: false });
    }
  });

  it("rejects a non-boolean includeInactive value", async () => {
    const response = await request(app).get("/api/courts?includeInactive=maybe").expect(422);
    expect(response.body.errors).toEqual([expect.objectContaining({ field: "includeInactive" })]);
  });
});
