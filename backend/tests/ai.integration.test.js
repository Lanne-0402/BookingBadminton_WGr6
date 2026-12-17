// @ts-check
const request = require("supertest");
const app = require("../src/app");
const Court = require("../src/models/Court");
const Booking = require("../src/models/Booking");
const { parseVietnameseBookingIntent } = require("../src/utils/aiIntentParser");
const { createAiAssistantService } = require("../src/services/aiAssistantService");
const { getTodayDateVN, addDaysVN } = require("../src/utils/timeHelper");
const {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
  seedCourtFixture,
} = require("./setup");

/** @param {number} daysAhead */
const futureVnDate = (daysAhead) => addDaysVN(getTodayDateVN(), daysAhead);

describe("AI Booking Assistant (parser + service + /api/ai/assistant)", () => {
  beforeAll(async () => {
    await connectTestDB();
  });
  beforeEach(async () => {
    await clearTestDB();
  });
  afterAll(async () => {
    await disconnectTestDB();
  });

  it("parses Vietnamese dates, peak/evening times, surface types, price cap, and extras", () => {
    // 2026-12-15 09:00 UTC+7
    const fixedNow = Date.parse("2026-12-15T09:00:00+07:00");

    const q1 = parseVietnameseBookingIntent(
      "Tìm sân thảm PVC ở Thủ Đức tối mai 18h-20h + 2 vợt 1 ống cầu",
      fixedNow
    );
    expect(q1.action).toBe("search");
    expect(q1.date).toBe("2026-12-16");
    expect(q1.startTime).toBe("18:00");
    expect(q1.endTime).toBe("20:00");
    expect(q1.durationHours).toBe(2);
    expect(q1.surfaceType).toBe("THAM_PVC");
    expect(q1.racketCount).toBe(2);
    expect(q1.shuttlecockTubes).toBe(1);
    expect(q1.keyword).toContain("thu duc");

    const q2 = parseVietnameseBookingIntent(
      "Sân gỗ giá rẻ dưới 100k ngày 20/12 lúc 6h tối",
      fixedNow
    );
    expect(q2.date).toBe("2026-12-20");
    expect(q2.startTime).toBe("18:00");
    expect(q2.endTime).toBe("20:00");
    expect(q2.surfaceType).toBe("SAN_GO");
    expect(q2.maxPrice).toBe(100000);
    expect(q2.sortByPrice).toBe(true);

    const q3 = parseVietnameseBookingIntent("Xem lịch đặt của tôi", fixedNow);
    expect(q3.action).toBe("my_bookings");
  });

  it("validates payload (422) and returns grounded quotes while skipping maintenance courts", async () => {
    const emptyRes = await request(app).post("/api/ai/assistant").send({ message: "   " });
    expect(emptyRes.status).toBe(422);

    const longRes = await request(app)
      .post("/api/ai/assistant")
      .send({ message: "a".repeat(501) });
    expect(longRes.status).toBe(422);

    const { facility, court } = await seedCourtFixture();
    await Court.create({
      name: "San Bao Tri",
      slug: "san-bao-tri",
      facilityId: facility._id,
      surfaceType: "THAM_PVC",
      pricePerHour: 60000,
      peakPricePerHour: 90000,
      status: "MAINTENANCE",
      isActive: true,
    });

    const targetDate = futureVnDate(2);
    const res = await request(app)
      .post("/api/ai/assistant")
      .send({
        message: `Tìm sân thảm PVC ngày ${targetDate} 17h-19h + 1 vợt`,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.mode).toBe("smart-local");
    expect(res.body.data.recommendations.length).toBe(1);

    const rec = res.body.data.recommendations[0];
    expect(rec.courtId).toBe(court._id.toString());
    expect(rec.requestedMatched).toBe(true);
    expect(rec.startTime).toBe("17:00");
    expect(rec.endTime).toBe("19:00");
    // 2h peak (2 * 120k = 240k) - 10% (-24k) + 1 racket (25k) = 241,000đ
    expect(rec.quote.courtPrice).toBe(240000);
    expect(rec.quote.discountAmount).toBe(24000);
    expect(rec.quote.extrasTotal).toBe(25000);
    expect(rec.quote.totalPrice).toBe(241000);
  });

  it("suggests nearest contiguous available window when requested slots are already booked", async () => {
    const { court, facility, user } = await seedCourtFixture();
    const targetDate = futureVnDate(3);

    await Booking.create({
      userId: user._id,
      courtId: court._id,
      facilityId: facility._id,
      customerName: "Booked User",
      customerPhone: "0912345678",
      date: targetDate,
      startTime: "17:00",
      endTime: "19:00",
      durationHours: 2,
      courtPrice: 216000,
      discountAmount: 24000,
      totalPrice: 216000,
      status: "CONFIRMED",
    });

    const res = await request(app)
      .post("/api/ai/assistant")
      .send({ message: `Đặt sân ngày ${targetDate} 17h-19h` });

    expect(res.status).toBe(200);
    expect(res.body.data.recommendations.length).toBe(1);
    const rec = res.body.data.recommendations[0];
    expect(rec.requestedMatched).toBe(false);
    // Closest 2h free window next to 17:00 is either 15:00-17:00 or 19:00-21:00
    expect(["15:00", "19:00"]).toContain(rec.startTime);
    expect(rec.durationHours).toBe(2);
  });

  it("protects my_bookings for guests and returns real bookings for authenticated users", async () => {
    const guestRes = await request(app)
      .post("/api/ai/assistant")
      .send({ message: "Xem lịch của tôi" });
    expect(guestRes.status).toBe(200);
    expect(guestRes.body.data.myBookings).toEqual([]);
    expect(guestRes.body.data.reply).toContain("đăng nhập");

    const { court, facility, user, userToken } = await seedCourtFixture();
    const targetDate = futureVnDate(2);
    const created = await Booking.create({
      userId: user._id,
      courtId: court._id,
      facilityId: facility._id,
      customerName: "Nguyễn Văn An",
      customerPhone: "0912345678",
      date: targetDate,
      startTime: "08:00",
      endTime: "09:00",
      durationHours: 1,
      courtPrice: 80000,
      discountAmount: 0,
      totalPrice: 80000,
      status: "PENDING",
    });

    const authRes = await request(app)
      .post("/api/ai/assistant")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ message: "Xem lịch đặt của tôi" });

    expect(authRes.status).toBe(200);
    expect(authRes.body.data.myBookings.length).toBe(1);
    expect(authRes.body.data.myBookings[0].bookingCode).toBe(created.bookingCode);
  });

  it("supports optional OpenAI-compatible LLM phrasing and fails open to smart-local on error", async () => {
    await seedCourtFixture();
    const targetDate = futureVnDate(2);

    const llmService = createAiAssistantService({
      envFn: () => ({
        AI_API_KEY: "test-key",
        AI_BASE_URL: "https://mock-llm.local/v1",
        AI_MODEL: "gpt-4o-mini",
      }),
      fetchFn: /** @type {any} */ (
        async () => ({
          ok: true,
          json: async () => ({
            choices: [{ message: { content: "Gợi ý sân PVC còn trống lúc 18:00–20:00, bạn bấm Giữ chỗ 5p nhé." } }],
          }),
        })
      ),
    });

    const okResult = await llmService.handleMessage({
      message: `Tìm sân ngày ${targetDate} 18h-20h`,
    });
    expect(okResult.mode).toBe("llm");
    expect(okResult.reply).toContain("Giữ chỗ 5p");
    expect(okResult.recommendations.length).toBe(1);

    const failingService = createAiAssistantService({
      envFn: () => ({ AI_API_KEY: "test-key" }),
      fetchFn: /** @type {any} */ (
        async () => {
          throw new Error("ETIMEDOUT");
        }
      ),
    });

    const fallbackResult = await failingService.handleMessage({
      message: `Tìm sân ngày ${targetDate} 18h-20h`,
    });
    expect(fallbackResult.mode).toBe("smart-local");
    expect(fallbackResult.recommendations.length).toBe(1);
    expect(fallbackResult.reply.length).toBeGreaterThan(10);
  });
});
