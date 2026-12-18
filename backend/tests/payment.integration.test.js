// @ts-check
const request = require("supertest");
const app = require("../src/app");
const Booking = require("../src/models/Booking");
const { createBookingService, PENDING_EXPIRY_MS } = require("../src/services/bookingService");
const { createSlotLockStore } = require("../src/services/slotLockStore");
const { createSlotHoldService } = require("../src/services/slotHoldService");
const { clearIdempotencyStore } = require("../src/middlewares/idempotency");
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
    clearIdempotencyStore();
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

  it("prevents lost updates on concurrent pay/complete/cancel and auto-expires stale PENDING bookings", async () => {
    let nowMs = Date.now();
    const lockStore = createSlotLockStore({ nowFn: () => nowMs });
    const holdSvc = createSlotHoldService({ store: lockStore, nowFn: () => nowMs, isEnabledFn: () => true });
    const svc = createBookingService({ holdService: holdSvc, nowFn: () => nowMs });

    const { court, user, userToken, admin } = await seedCourtFixture();
    const date = futureVnDate(4);

    // 1. Auto-expire unpaid PENDING bookings past PENDING_EXPIRY_MS & ignore past-date PENDING in cap
    await Booking.create({
      userId: user._id,
      courtId: court._id,
      facilityId: court.facilityId,
      customerName: "Old Pending",
      customerPhone: "0912345678",
      date: "2020-01-01",
      startTime: "08:00",
      endTime: "09:00",
      durationHours: 1,
      courtPrice: 80000,
      discountAmount: 0,
      totalPrice: 80000,
      status: "PENDING",
    });

    const createdBookings = [];
    for (let i = 0; i < 5; i += 1) {
      const hour = String(6 + i).padStart(2, "0");
      const endHour = String(7 + i).padStart(2, "0");
      const b = await svc.createBooking({
        userId: user._id.toString(),
        courtId: court._id.toString(),
        date,
        startTime: `${hour}:00`,
        endTime: `${endHour}:00`,
        customerName: "Nguyễn Văn A",
        customerPhone: "0912345678",
      });
      createdBookings.push(b);
    }

    // Past-date PENDING did not eat today's 5-cap, and 6th active booking fails with 409
    await expect(
      svc.createBooking({
        userId: user._id.toString(),
        courtId: court._id.toString(),
        date,
        startTime: "11:00",
        endTime: "12:00",
        customerName: "Nguyễn Văn A",
        customerPhone: "0912345678",
      })
    ).rejects.toMatchObject({ status: 409 });

    // Advance clock past 15m -> lazy-expiry frees slots & quota
    nowMs += PENDING_EXPIRY_MS + 1000;
    const slotsAfterExpiry = await svc.getAvailableSlots({
      courtId: court._id.toString(),
      date,
      userId: user._id.toString(),
    });
    expect(slotsAfterExpiry.slots.find((s) => s.startTime === "06:00")?.status).toBe("available");

    const rebooked = await svc.createBooking({
      userId: user._id.toString(),
      courtId: court._id.toString(),
      date,
      startTime: "06:00",
      endTime: "07:00",
      customerName: "Nguyễn Văn A",
      customerPhone: "0912345678",
    });
    expect(rebooked.status).toBe("PENDING");

    // 2. CAS guard: payBookingMock cannot revert COMPLETED -> CONFIRMED if admin completes concurrently
    const confirmedBooking = await svc.createBooking({
      userId: user._id.toString(),
      courtId: court._id.toString(),
      date,
      startTime: "14:00",
      endTime: "15:00",
      customerName: "CAS Test",
      customerPhone: "0912345678",
    });
    await svc.updateBookingStatus({
      bookingId: confirmedBooking._id.toString(),
      status: "CONFIRMED",
      adminId: admin._id.toString(),
    });

    const origFindOneAndUpdate = Booking.findOneAndUpdate.bind(Booking);
    let injectedComplete = false;
    const spy = vi.spyOn(Booking, "findOneAndUpdate").mockImplementation(
      /** @type {any} */ (
        (filter, update, opts) => {
          const query = origFindOneAndUpdate(filter, update, opts);
          if (
            !injectedComplete &&
            filter &&
            typeof filter === "object" &&
            "paymentStatus" in filter &&
            filter.status === "CONFIRMED"
          ) {
            injectedComplete = true;
            const origExec = query.exec.bind(query);
            query.exec = async () => {
              await origFindOneAndUpdate(
                { _id: confirmedBooking._id },
                { $set: { status: "COMPLETED" } },
                { new: true }
              );
              return origExec();
            };
          }
          return query;
        }
      )
    );

    await expect(
      svc.payBookingMock({
        bookingId: confirmedBooking._id.toString(),
        userId: user._id.toString(),
        role: "USER",
        paymentMethod: "VIETQR",
      })
    ).rejects.toMatchObject({ status: 409 });

    const persistedAfterCas = await Booking.findById(confirmedBooking._id).lean();
    expect(persistedAfterCas?.status).toBe("COMPLETED");
    expect(persistedAfterCas?.paymentStatus).toBe("UNPAID");
    spy.mockRestore();

    // 3. Atomic pipeline cancel: even if payment completes right before cancel updates DB, status=CANCELLED gets paymentStatus=REFUNDED
    const raceCancelBooking = await svc.createBooking({
      userId: user._id.toString(),
      courtId: court._id.toString(),
      date,
      startTime: "16:00",
      endTime: "17:00",
      customerName: "Refund Race",
      customerPhone: "0912345678",
    });

    let injectedPay = false;
    const cancelSpy = vi.spyOn(Booking, "findOneAndUpdate").mockImplementation(
      /** @type {any} */ (
        (filter, update, opts) => {
          const query = origFindOneAndUpdate(filter, update, opts);
          if (!injectedPay && Array.isArray(update)) {
            injectedPay = true;
            const origExec = query.exec.bind(query);
            query.exec = async () => {
              await origFindOneAndUpdate(
                { _id: raceCancelBooking._id },
                { $set: { status: "CONFIRMED", paymentStatus: "PAID", paymentRef: "VQR-RACE" } },
                { new: true }
              );
              return origExec();
            };
          }
          return query;
        }
      )
    );

    const cancelledAfterPay = await svc.cancelBooking({
      bookingId: raceCancelBooking._id.toString(),
      userId: user._id.toString(),
      cancelReason: "Đổi lịch",
    });
    expect(cancelledAfterPay.status).toBe("CANCELLED");
    expect(cancelledAfterPay.paymentStatus).toBe("REFUNDED");
    cancelSpy.mockRestore();
    expect(userToken).toBeTruthy();
  });

  it("supports Idempotency-Key replay on createBooking and payBookingMock while rejecting payload mismatch and invalid keys", async () => {
    const { court, userToken } = await seedCourtFixture();
    const date = futureVnDate(5);

    const badKeyRes = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${userToken}`)
      .set("Idempotency-Key", "bad")
      .send({
        courtId: court._id.toString(),
        date,
        startTime: "08:00",
        endTime: "09:00",
        customerName: "Nguyễn Văn A",
        customerPhone: "0912345678",
      });
    expect(badKeyRes.status).toBe(400);

    const createPayload = {
      courtId: court._id.toString(),
      date,
      startTime: "08:00",
      endTime: "10:00",
      customerName: "Nguyễn Văn A",
      customerPhone: "0912345678",
    };

    const createKey = "idem-create-20261218-0001";
    const firstCreate = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${userToken}`)
      .set("Idempotency-Key", createKey)
      .send(createPayload);
    expect(firstCreate.status).toBe(201);
    expect(firstCreate.headers["idempotency-replayed"]).toBeUndefined();

    // Exact same key + body replays exact 201 payload without creating a second booking
    const replayCreate = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${userToken}`)
      .set("Idempotency-Key", createKey)
      .send(createPayload);
    expect(replayCreate.status).toBe(201);
    expect(replayCreate.headers["idempotency-replayed"]).toBe("true");
    expect(replayCreate.body.data._id).toBe(firstCreate.body.data._id);
    expect(replayCreate.body.data.bookingCode).toBe(firstCreate.body.data.bookingCode);
    expect(await Booking.countDocuments()).toBe(1);

    // Reusing same key for a different slot fails fast with 409
    const mismatchCreate = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${userToken}`)
      .set("Idempotency-Key", createKey)
      .send({ ...createPayload, startTime: "10:00", endTime: "12:00" });
    expect(mismatchCreate.status).toBe(409);

    const bookingId = firstCreate.body.data._id;
    const payKey = `pay:${bookingId}`;

    const firstPay = await request(app)
      .post(`/api/bookings/${bookingId}/pay`)
      .set("Authorization", `Bearer ${userToken}`)
      .set("Idempotency-Key", payKey)
      .send({ paymentMethod: "VIETQR" });
    expect(firstPay.status).toBe(200);
    expect(firstPay.body.data.paymentStatus).toBe("PAID");

    // Replaying payment with same Idempotency-Key returns 200 with Idempotency-Replayed: true instead of 409
    const replayPay = await request(app)
      .post(`/api/bookings/${bookingId}/pay`)
      .set("Authorization", `Bearer ${userToken}`)
      .set("Idempotency-Key", payKey)
      .send({ paymentMethod: "VIETQR" });
    expect(replayPay.status).toBe(200);
    expect(replayPay.headers["idempotency-replayed"]).toBe("true");
    expect(replayPay.body.data.paymentRef).toBe(firstPay.body.data.paymentRef);

    // Different Idempotency-Key on already-paid booking still enforces 409 conflict
    const secondKeyPay = await request(app)
      .post(`/api/bookings/${bookingId}/pay`)
      .set("Authorization", `Bearer ${userToken}`)
      .set("Idempotency-Key", "pay-another-attempt-9999")
      .send({ paymentMethod: "VIETQR" });
    expect(secondKeyPay.status).toBe(409);
  });
});
