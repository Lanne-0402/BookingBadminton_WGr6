const request = require("supertest");
const app = require("../src/app");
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
