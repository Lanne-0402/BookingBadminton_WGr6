// @ts-check
const request = require("supertest");
const app = require("../src/app");
const { getTodayDateVN } = require("../src/utils/timeHelper");
const {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
  seedCourtFixture,
} = require("./setup");

/** @param {number} daysAhead */
const futureVnDate = (daysAhead) => {
  const today = getTodayDateVN();
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + daysAhead)).toISOString().slice(0, 10);
};

describe("VietQR Mock Payment & Financial Stats Integration", () => {
  beforeAll(async () => {
    await connectTestDB();
  });
  beforeEach(async () => {
    await clearTestDB();
  });
  afterAll(async () => {
    await disconnectTestDB();
  });

  it("pays a PENDING booking via VIETQR (auto-CONFIRMED), blocks double-pay 409, refunds on cancel, and aggregates paymentSummary", async () => {
    const { court, userToken, adminToken } = await seedCourtFixture();
    const date = futureVnDate(3);

    const created = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        courtId: court._id.toString(),
        date,
        startTime: "18:00",
        endTime: "20:00",
        customerName: "Nguyễn Văn A",
        customerPhone: "0912345678",
      });
    expect(created.status).toBe(201);
    const bookingId = created.body.data._id;
    expect(created.body.data.paymentStatus).toBe("UNPAID");

    const paid = await request(app)
      .post(`/api/bookings/${bookingId}/pay`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ paymentMethod: "VIETQR" });
    expect(paid.status).toBe(200);
    expect(paid.body.data.paymentStatus).toBe("PAID");
    expect(paid.body.data.status).toBe("CONFIRMED");
    expect(paid.body.data.paymentRef).toContain("VQR-BDM-");

    const doublePay = await request(app)
      .post(`/api/bookings/${bookingId}/pay`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ paymentMethod: "VIETQR" });
    expect(doublePay.status).toBe(409);

    const statsPaid = await request(app)
      .get("/api/stats/overview")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(statsPaid.status).toBe(200);
    expect(statsPaid.body.data.paymentSummary.paidCount).toBe(1);
    expect(statsPaid.body.data.paymentSummary.paidRevenue).toBe(created.body.data.totalPrice);

    const cancelled = await request(app)
      .patch(`/api/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ cancelReason: "Bận đột xuất" });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.paymentStatus).toBe("REFUNDED");

    // Flow 2: CONFIRMED -> USER paying marks PAID without self-completing; ADMIN counter checkout marks COMPLETED + PAID
    const userConfirmedBooking = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        courtId: court._id.toString(),
        date,
        startTime: "08:00",
        endTime: "09:00",
        customerName: "Lê C",
        customerPhone: "0977666555",
      });
    expect(userConfirmedBooking.status).toBe(201);
    const userConfId = userConfirmedBooking.body.data._id;

    await request(app)
      .patch(`/api/admin/bookings/${userConfId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "CONFIRMED" });

    const paidByUser = await request(app)
      .post(`/api/bookings/${userConfId}/pay`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ paymentMethod: "VIETQR" });
    expect(paidByUser.status).toBe(200);
    expect(paidByUser.body.data.status).toBe("CONFIRMED");
    expect(paidByUser.body.data.paymentStatus).toBe("PAID");

    const postPlay = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        courtId: court._id.toString(),
        date,
        startTime: "10:00",
        endTime: "12:00",
        customerName: "Trần B",
        customerPhone: "0988777666",
      });
    expect(postPlay.status).toBe(201);
    const postPlayId = postPlay.body.data._id;

    const confirmed = await request(app)
      .patch(`/api/admin/bookings/${postPlayId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "CONFIRMED" });
    expect(confirmed.status).toBe(200);

    const paidByAdmin = await request(app)
      .post(`/api/bookings/${postPlayId}/pay`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ paymentMethod: "VIETQR" });
    expect(paidByAdmin.status).toBe(200);
    expect(paidByAdmin.body.data.status).toBe("COMPLETED");
    expect(paidByAdmin.body.data.paymentStatus).toBe("PAID");
  });
});
