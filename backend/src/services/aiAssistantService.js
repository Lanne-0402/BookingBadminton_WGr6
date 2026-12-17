// @ts-check
const Court = require("../models/Court");
const Facility = require("../models/Facility");
const { bookingService } = require("./bookingService");
const { literalSearch } = require("../utils/search");
const { parseHour } = require("../utils/priceHelper");
const { getTodayDateVN, addDaysVN, isWithinAdvanceWindow } = require("../utils/timeHelper");
const { parseVietnameseBookingIntent } = require("../utils/aiIntentParser");
const { logEvent } = require("../utils/logger");

/** @param {number} amount */
const formatVnd = (amount) => `${new Intl.NumberFormat("vi-VN").format(Math.round(amount))}đ`;

/** @param {string} dateStr */
const formatDateVN = (dateStr) => {
  const parts = String(dateStr || "").split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;
};

/** @param {{ status?: string, heldByMe?: boolean }} slot */
const isBookableSlot = (slot) =>
  slot.status === "available" || (slot.status === "held" && slot.heldByMe === true);

/**
 * Find exact requested contiguous slot window or the nearest available alternative.
 * @param {Array<{ startTime: string, endTime: string, status: string, heldByMe?: boolean }>} slots
 * @param {string} preferredStart
 * @param {number} targetDuration
 */
const findContiguousWindow = (slots, preferredStart, targetDuration) => {
  const safeDur = Math.min(4, Math.max(1, targetDuration));
  const bookable = slots.filter(isBookableSlot);
  if (bookable.length === 0) return null;

  /** @param {number} windowLen */
  const collectWindows = (windowLen) => {
    /** @type {Array<{ startTime: string, endTime: string, durationHours: number, startHour: number }>} */
    const found = [];
    for (let i = 0; i <= slots.length - windowLen; i += 1) {
      let ok = true;
      const baseHour = parseHour(slots[i].startTime);
      for (let j = 0; j < windowLen; j += 1) {
        const cur = slots[i + j];
        if (!isBookableSlot(cur) || parseHour(cur.startTime) !== baseHour + j) {
          ok = false;
          break;
        }
      }
      if (ok) {
        found.push({
          startTime: slots[i].startTime,
          endTime: slots[i + windowLen - 1].endTime,
          durationHours: windowLen,
          startHour: baseHour,
        });
      }
    }
    return found;
  };

  const exactCandidates = collectWindows(safeDur);
  const exact = exactCandidates.find((w) => w.startTime === preferredStart);
  if (exact) {
    return {
      startTime: exact.startTime,
      endTime: exact.endTime,
      durationHours: exact.durationHours,
      requestedMatched: true,
      availableCount: bookable.length,
    };
  }

  const prefHour = parseHour(preferredStart);
  const pool = exactCandidates.length > 0 ? exactCandidates : collectWindows(1);
  if (pool.length === 0) return null;

  pool.sort((a, b) => {
    const distDiff = Math.abs(a.startHour - prefHour) - Math.abs(b.startHour - prefHour);
    return distDiff !== 0 ? distDiff : a.startHour - b.startHour;
  });

  return {
    startTime: pool[0].startTime,
    endTime: pool[0].endTime,
    durationHours: pool[0].durationHours,
    requestedMatched: false,
    availableCount: bookable.length,
  };
};

/**
 * Score how well a court + facility matches a keyword phrase.
 * @param {any} court
 * @param {any} facility
 * @param {string} keyword
 */
const scoreKeywordMatch = (court, facility, keyword) => {
  if (!keyword) return 1;
  const haystack = `${court.name || ""} ${facility.name || ""} ${facility.district || ""} ${facility.address || ""}`;
  if (literalSearch(keyword).test(haystack)) return 10;

  const tokens = keyword.split(/\s+/).filter((t) => t.length >= 2);
  let matched = 0;
  for (const t of tokens) {
    if (literalSearch(t).test(haystack)) matched += 1;
  }
  return matched;
};

/**
 * @param {{
 *   bookingSvc?: typeof bookingService,
 *   fetchFn?: typeof fetch,
 *   nowFn?: () => number,
 *   envFn?: () => NodeJS.ProcessEnv
 * }} [options]
 */
const createAiAssistantService = (options = {}) => {
  const bookingSvc = options.bookingSvc || bookingService;
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  const getNow = options.nowFn || (() => Date.now());
  const getEnv = options.envFn || (() => process.env);

  /**
   * Optional OpenAI-compatible LLM phrasing strictly grounded to real tool outputs.
   * Falls back silently to deterministic reply if key is absent or network/upstream fails.
   * @param {{
   *   message: string,
   *   history: Array<{ role: "user" | "assistant", content: string }>,
   *   fallbackReply: string,
   *   groundedData: Record<string, unknown>
   * }} params
   */
  const synthesizeReply = async ({ message, history, fallbackReply, groundedData }) => {
    const env = getEnv();
    const apiKey = env.AI_API_KEY ? env.AI_API_KEY.trim() : "";
    if (!apiKey || typeof fetchFn !== "function") {
      return { reply: fallbackReply, mode: /** @type {const} */ ("smart-local") };
    }

    const baseUrl = (env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
    const model = env.AI_MODEL || "gpt-4o-mini";

    const systemPrompt = [
      "Bạn là Trợ lý đặt sân cầu lông BooBad.",
      "Chỉ được phép trả lời dựa trên dữ liệu JSON thật được cung cấp dưới đây. Tuyệt đối không bịa thêm tên sân, giá tiền, khung giờ hay trạng thái đơn.",
      "Trả lời bằng tiếng Việt tự nhiên, ngắn gọn tối đa 80 từ, hướng dẫn người dùng bấm nút Giữ chỗ 5p hoặc Đặt ngay trên thẻ gợi ý nếu có.",
      `Dữ liệu hệ thống:\n${JSON.stringify(groundedData)}`,
    ].join("\n\n");

    const trimmedHistory = (history || [])
      .slice(-6)
      .filter((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string")
      .map((t) => ({ role: t.role, content: t.content.slice(0, 500) }));

    try {
      const response = await fetchFn(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.25,
          max_tokens: 280,
          messages: [
            { role: "system", content: systemPrompt },
            ...trimmedHistory,
            { role: "user", content: message },
          ],
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const json = /** @type {any} */ (await response.json());
      const content = json?.choices?.[0]?.message?.content;
      if (typeof content === "string" && content.trim().length > 0) {
        return { reply: content.trim(), mode: /** @type {const} */ ("llm") };
      }
      return { reply: fallbackReply, mode: /** @type {const} */ ("smart-local") };
    } catch (err) {
      logEvent("warn", "ai.llm_fallback", {
        error: err instanceof Error ? err.message : String(err),
      });
      return { reply: fallbackReply, mode: /** @type {const} */ ("smart-local") };
    }
  };

  /**
   * @param {{
   *   message: string,
   *   history?: Array<{ role: "user" | "assistant", content: string }>,
   *   context?: { courtId?: string, date?: string },
   *   userId?: string
   * }} params
   */
  const handleMessage = async ({ message, history = [], context = {}, userId }) => {
    const nowMs = getNow();
    const intent = parseVietnameseBookingIntent(message, nowMs);
    const today = getTodayDateVN(nowMs);
    const tomorrow = addDaysVN(today, 1);

    if (
      !intent.dateExplicit &&
      context?.date &&
      isWithinAdvanceWindow(context.date, nowMs)
    ) {
      intent.date = context.date;
    }

    if (intent.action === "help") {
      const quickReplies = [
        "Tìm sân tối mai 18h-20h",
        "Sân thảm PVC giá rẻ + 2 vợt",
        "Xem lịch đặt sân của tôi",
      ];
      const fallbackReply =
        "Mình có thể tìm sân còn trống theo ngày/giờ, báo giá giờ cao điểm & ưu đãi giảm 10% khi đặt từ 2 giờ, giữ chỗ 5 phút và tạo đơn đặt sân kèm VietQR. Bạn muốn tìm sân khu vực hoặc khung giờ nào?";
      const { reply, mode } = await synthesizeReply({
        message,
        history,
        fallbackReply,
        groundedData: { action: "help", capabilities: quickReplies },
      });
      return {
        reply,
        mode,
        intent,
        recommendations: [],
        myBookings: [],
        quickReplies,
      };
    }

    if (intent.action === "my_bookings") {
      if (!userId) {
        return {
          reply: "Bạn cần đăng nhập tài khoản để xem các đơn đặt sân của mình. Bạn vẫn có thể hỏi mình tìm sân trống và báo giá trước nhé.",
          mode: "smart-local",
          intent,
          recommendations: [],
          myBookings: [],
          quickReplies: ["Tìm sân tối mai 18h-20h", "Sân thảm PVC giá rẻ"],
        };
      }

      const res = await bookingSvc.getMyBookings({ userId, page: 1, limit: 5 });
      const items = (res.data || []).map((/** @type {any} */ b) => ({
        _id: String(b._id),
        bookingCode: b.bookingCode,
        courtName: typeof b.courtId === "object" && b.courtId ? b.courtId.name : "Sân cầu lông",
        facilityName: typeof b.facilityId === "object" && b.facilityId ? b.facilityId.name : "",
        date: b.date,
        startTime: b.startTime,
        endTime: b.endTime,
        totalPrice: b.totalPrice,
        status: b.status,
        paymentStatus: b.paymentStatus,
      }));

      const fallbackReply =
        items.length === 0
          ? "Bạn chưa có đơn đặt sân nào. Hãy cho mình biết ngày giờ muốn chơi để mình gợi ý sân trống nhé."
          : `Bạn hiện có ${res.pagination?.total ?? items.length} đơn đặt sân (mới nhất: ${items[0].bookingCode} — ${items[0].courtName}, ${formatDateVN(items[0].date)} ${items[0].startTime}–${items[0].endTime}, ${formatVnd(items[0].totalPrice)}).`;

      const { reply, mode } = await synthesizeReply({
        message,
        history,
        fallbackReply,
        groundedData: { action: "my_bookings", total: res.pagination?.total ?? items.length, bookings: items },
      });

      return {
        reply,
        mode,
        intent,
        recommendations: [],
        myBookings: items,
        quickReplies: ["Tìm sân tối mai 18h-20h", "Báo giá 2 giờ tối thứ 7"],
      };
    }

    // Validate 0..30 day booking horizon
    if (!isWithinAdvanceWindow(intent.date, nowMs)) {
      const maxDate = addDaysVN(today, 30);
      return {
        reply: `Hệ thống chỉ hỗ trợ đặt sân từ hôm nay (${formatDateVN(today)}) đến tối đa 30 ngày tới (${formatDateVN(maxDate)}). Bạn chọn lại ngày trong khoảng này nhé.`,
        mode: "smart-local",
        intent,
        recommendations: [],
        myBookings: [],
        quickReplies: [`Tìm sân ngày ${formatDateVN(tomorrow)} 18h-20h`, "Sân giá rẻ hôm nay"],
      };
    }

    const activeFacilities = await Facility.find({ isActive: true }).lean();
    if (activeFacilities.length === 0) {
      return {
        reply: "Hiện chưa có cơ sở sân nào đang mở hoạt động trên hệ thống.",
        mode: "smart-local",
        intent,
        recommendations: [],
        myBookings: [],
        quickReplies: [],
      };
    }

    const facilityMap = new Map();
    const activeFacilityIds = [];
    for (const fac of activeFacilities) {
      facilityMap.set(fac._id.toString(), fac);
      activeFacilityIds.push(fac._id);
    }

    /** @type {Record<string, unknown>} */
    const courtQuery = {
      facilityId: { $in: activeFacilityIds },
      isActive: true,
      status: "ACTIVE",
    };
    if (intent.surfaceType) {
      courtQuery.surfaceType = intent.surfaceType;
    }
    if (intent.maxPrice) {
      courtQuery.pricePerHour = { $lte: intent.maxPrice };
    }
    if (context?.courtId && !intent.keyword && !intent.surfaceType && !intent.maxPrice) {
      courtQuery._id = context.courtId;
    }

    let candidateCourts = await Court.find(courtQuery).lean();
    let relaxedFilters = false;

    if (candidateCourts.length === 0 && (intent.surfaceType || intent.maxPrice || context?.courtId)) {
      relaxedFilters = true;
      candidateCourts = await Court.find({
        facilityId: { $in: activeFacilityIds },
        isActive: true,
        status: "ACTIVE",
      }).lean();
    }

    const scored = candidateCourts
      .map((court) => {
        const facility = facilityMap.get(court.facilityId.toString());
        if (!facility) return null;
        const kwScore = scoreKeywordMatch(court, facility, intent.keyword);
        return { court, facility, kwScore };
      })
      .filter(Boolean);

    const keywordMatched = intent.keyword
      ? scored.filter((item) => /** @type {any} */ (item).kwScore > 0)
      : scored;

    let workingList = keywordMatched;
    if (keywordMatched.length === 0 && scored.length > 0) {
      relaxedFilters = true;
      workingList = scored;
    }

    workingList.sort((a, b) => {
      const ia = /** @type {any} */ (a);
      const ib = /** @type {any} */ (b);
      if (ib.kwScore !== ia.kwScore) return ib.kwScore - ia.kwScore;
      if (intent.sortByPrice) return ia.court.pricePerHour - ib.court.pricePerHour;
      return ia.court.pricePerHour - ib.court.pricePerHour;
    });

    const topCandidates = workingList.slice(0, 5);
    /** @type {Array<Record<string, unknown>>} */
    const recommendations = [];

    for (const item of topCandidates) {
      if (recommendations.length >= 3) break;
      const { court, facility } = /** @type {any} */ (item);
      const courtId = court._id.toString();

      try {
        const slotsRes = await bookingSvc.getAvailableSlots({
          courtId,
          date: intent.date,
          userId,
        });
        const win = findContiguousWindow(
          slotsRes.slots || [],
          intent.startTime,
          intent.durationHours
        );
        if (!win) continue;

        const quote = await bookingSvc.getBookingQuote({
          courtId,
          startTime: win.startTime,
          endTime: win.endTime,
          racketCount: intent.racketCount,
          shuttlecockTubes: intent.shuttlecockTubes,
        });

        recommendations.push({
          courtId,
          courtName: court.name,
          courtSlug: court.slug,
          surfaceType: court.surfaceType,
          facilityName: facility.name,
          district: facility.district,
          pricePerHour: court.pricePerHour,
          peakPricePerHour: court.peakPricePerHour,
          date: intent.date,
          startTime: win.startTime,
          endTime: win.endTime,
          durationHours: win.durationHours,
          requestedMatched: win.requestedMatched,
          availableCount: win.availableCount,
          holdEnabled: slotsRes.holdEnabled,
          extras: {
            racketCount: intent.racketCount,
            shuttlecockTubes: intent.shuttlecockTubes,
          },
          quote,
        });
      } catch {
        // Skip court if requested hour falls outside specific facility constraints
      }
    }

    let fallbackReply = "";
    if (recommendations.length === 0) {
      fallbackReply = `Ngày ${formatDateVN(intent.date)} hiện không còn khung giờ trống phù hợp tại các sân đang mở. Bạn thử chuyển sang ngày mai (${formatDateVN(tomorrow)}) hoặc đổi khung giờ nhé.`;
    } else {
      const top = /** @type {any} */ (recommendations[0]);
      const prefix = relaxedFilters
        ? `Không có sân khớp hoàn toàn tiêu chí bạn nhập, mình gợi ý ${recommendations.length} sân đang trống ngày ${formatDateVN(intent.date)}:`
        : `Mình tìm thấy ${recommendations.length} lựa chọn còn trống ngày ${formatDateVN(intent.date)}:`;
      const matchHint = top.requestedMatched
        ? `Khớp khung ${top.startTime}–${top.endTime}`
        : `Khung ${intent.startTime}–${intent.endTime} đã kín/ngoài giờ, gần nhất còn trống ${top.startTime}–${top.endTime}`;
      const discountText =
        top.quote.discountAmount > 0
          ? ` (đã giảm 10% = -${formatVnd(top.quote.discountAmount)})`
          : "";
      fallbackReply = `${prefix} Tốt nhất là ${top.courtName} (${top.facilityName} · ${top.district}) — ${matchHint}, tổng ${formatVnd(top.quote.totalPrice)}${discountText}. Bạn bấm "Giữ chỗ 5p" hoặc "Đặt ngay" bên dưới nhé.`;
    }

    const { reply, mode } = await synthesizeReply({
      message,
      history,
      fallbackReply,
      groundedData: {
        action: intent.action,
        date: intent.date,
        requestedTime: `${intent.startTime}-${intent.endTime}`,
        relaxedFilters,
        recommendations: recommendations.map((r) => ({
          courtName: r.courtName,
          facilityName: r.facilityName,
          district: r.district,
          surfaceType: r.surfaceType,
          date: r.date,
          slot: `${r.startTime}-${r.endTime}`,
          requestedMatched: r.requestedMatched,
          totalPrice: /** @type {any} */ (r.quote).totalPrice,
          discountAmount: /** @type {any} */ (r.quote).discountAmount,
        })),
      },
    });

    const quickReplies =
      recommendations.length > 0
        ? ["Thêm 2 vợt + 1 ống cầu", "Tìm sân giá rẻ hơn", "Xem lịch đặt sân của tôi"]
        : [`Tìm sân ngày ${formatDateVN(tomorrow)} 18h-20h`, "Tìm khung giờ buổi sáng 7h-9h"];

    return {
      reply,
      mode,
      intent,
      recommendations,
      myBookings: [],
      quickReplies,
    };
  };

  return {
    handleMessage,
  };
};

const aiAssistantService = createAiAssistantService();

module.exports = {
  createAiAssistantService,
  aiAssistantService,
  findContiguousWindow,
};
