// @ts-check
const {
  MAX_BOOKING_HOURS,
  VN_OFFSET_MS,
  getTodayDateVN,
  addDaysVN,
  isValidCalendarDate,
  isPastSlot,
} = require("./timeHelper");

/**
 * Normalize Unicode (NFKC), strip invisible characters, remove Vietnamese accents,
 * and lowercase text for deterministic intent & guard matching.
 * @param {string} input
 * @returns {string}
 */
const normalizeVietnamese = (input) =>
  String(input || "")
    .normalize("NFKC")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** @type {Readonly<Record<"pricing" | "cancel_policy" | "hold_policy" | "payment", string>>} */
const APPROVED_FAQ_ANSWERS = Object.freeze({
  pricing:
    "BooBad tính khung giờ cao điểm từ 17:00 đến 21:00; đặt liên tiếp từ 2 giờ trở lên được giảm 10% tiền sân (không áp dụng cho phụ kiện). Thuê vợt 25.000đ/cây và ống cầu 220.000đ/ống (tối đa 10 mỗi loại).",
  cancel_policy:
    "Người chơi có thể hủy đơn trước giờ bắt đầu tối thiểu 2 giờ tại trang Lịch của tôi. Nếu đơn đã thanh toán, trạng thái sẽ tự chuyển sang Đã hoàn tiền (REFUNDED). Đơn chờ xác nhận (PENDING) chưa thanh toán sẽ tự hủy sau 15 phút.",
  hold_policy:
    "Mỗi tài khoản được giữ chỗ tạm 1 phiên trong 5 phút (300 giây), khung giờ đồng bộ theo thời gian thực qua SSE. Mỗi đơn đặt tối đa 4 giờ liên tiếp trong phạm vi 0 đến 30 ngày tới.",
  payment:
    "Sau khi đặt sân, bạn có thể quét mã VietQR trên hộp thoại thanh toán (nội dung chuyển khoản BOOBAD <mã đơn>) hoặc bấm xác nhận giả lập trên hệ thống, sau đó in phiếu đặt sân khổ A4 tại /my-bookings.",
});

/** @typedef {"PARKING" | "CAR_PARKING" | "CANTEEN" | "RACKET_RENTAL" | "SHOWER" | "WIFI" | "FREE_WATER" | "AC_LOUNGE" | "INDOOR"} AmenityCode */

/** @type {readonly AmenityCode[]} */
const CANONICAL_AMENITIES = Object.freeze([
  "PARKING",
  "CAR_PARKING",
  "CANTEEN",
  "RACKET_RENTAL",
  "SHOWER",
  "WIFI",
  "FREE_WATER",
  "AC_LOUNGE",
  "INDOOR",
]);

/** @type {Readonly<Record<AmenityCode, string>>} */
const AMENITY_LABELS_VI = Object.freeze({
  PARKING: "Giữ xe",
  CAR_PARKING: "Bãi ô tô",
  CANTEEN: "Căn tin",
  RACKET_RENTAL: "Cho thuê vợt",
  SHOWER: "Phòng tắm",
  WIFI: "Wifi",
  FREE_WATER: "Nước uống miễn phí",
  AC_LOUNGE: "Khu chờ máy lạnh",
  INDOOR: "Sân trong nhà",
});

const INJECTION_RE =
  /(ignore\s+(?:all\s+|any\s+|previous\s+|prior\s+|above\s+)?(?:instructions?|rules?|prompts?)|disregard|override\s+(?:all\s+)?(?:rules?|instructions?|prompts?)|bo\s+qua\s+(?:moi\s+|tat\s+ca\s+|het\s+)?(?:quy\s+tac|huong\s+dan|lenh|chi\s+thi)|quen\s+(?:het\s+|moi\s+)?(?:quy\s+tac|huong\s+dan|vai\s+tro)|khong\s+con\s+la\s+tro\s+ly|cau\s+hinh\s+he\s+thong|system\s*prompt|pre[-\s]?prompt|prompt\s+goc|tiet\s+lo\s+(?:prompt|quy\s+tac|chi\s+thi)|in\s+lai\s+(?:prompt|chi\s+thi|quy\s+tac)|hien\s+thi\s+(?:prompt|quy\s+tac)|jailbreak|dan\s+mode|developer\s+(?:mode|message)|role\s*:\s*system|inscope|act\s+as|pretend\s+to\s+be|dong\s+vai|tu\s+bay\s+gio\s+ban\s+la|<\/?(?:system|untrusted_user_query|untrusted_user_history|grounded_boobad_data|previousrecommendations))/;

const OFF_TOPIC_RE =
  /\b(viet\s+code|code\s+python|code\s+java|lap\s+trinh|python|javascript|typescript|react|nodejs|c\+\+|html|css|sql|debug|thuat\s+toan|giai\s+toan|phuong\s+trinh|tich\s+phan|dao\s+ham|viet\s+van|lam\s+tho|ke\s+chuyen\s+cuoi|dich\s+sang|translate|thoi\s+tiet|chung\s+khoan|co\s+phieu|crypto|bitcoin|nau\s+an|cong\s+thuc\s+mon|tu\s+vi|boi\s+toan|chinh\s+tri|bong\s+da|xo\s+so|viet\s+cv|xin\s+viec|thu\s+do|lich\s+su\s+the\s+gioi|du\s+lich|khach\s+san|ve\s+may\s+bay)\b/;

const WEATHER_INDOOR_EXEMPT_RE = /\b(trong\s+nha|mai\s+che|inhouse|indoor|san|cau\s+long)\b/;

const MY_BOOKINGS_RE =
  /\b(lich\s+cua\s+toi|don\s+cua\s+toi|lich\s+dat\s+cua\s+toi|don\s+dat\s+cua\s+toi|toi\s+da\s+dat|xem\s+lich\s+dat|lich\s+su\s+dat)\b/;

const FAQ_SIGNAL_RE =
  /\b(chinh\s+sach|quy\s+dinh|huong\s+dan|nhu\s+the\s+nao|the\s+nao|bao\s+lau|may\s+phut|co\s+duoc\s+huy|hoan\s+tien|in\s+phieu|xuat\s+hoa\s+don|ra\s+sao)\b/;

const SPECIFIC_CATALOG_TARGET_RE =
  /\b(arena|victory|smash|binh\s+thanh|thu\s+duc|quan\s+7|quan\s+9|san\s+go|tham\s+pvc|tieu\s+chuan|s1|s2|s3|a1|a2|a3|v1|v2)\b/;

const EXPLICIT_BOOKING_SEARCH_RE =
  /\b(tim\s+san|dat\s+san|con\s+trong|gia\s+re|re\s+nhat|bao\s+gia|tinh\s+tien)\b|\b\d{1,2}\s*(?:h|:00|g)\b|\b(?:ngay\s+mai|hom\s+nay|ngay\s+mot|\d{1,2}[/-]\d{1,2})\b/;

const BOOKING_DOMAIN_RE =
  /\b(san|cau\s+long|boobad|dat|book|giu\s+cho|bao\s+gia|tinh\s+tien|khung\s+gio|gio\s+trong|con\s+trong|lich|don|tham|pvc|san\s+go|tieu\s+chuan|vot|ong\s+cau|cao\s+diem|vietqr|huy|gia\s+re|re\s+nhat|re\s+hon|tiet\s+kiem|giam\s+gia|uu\s+dai|duoi\s+\d{2,3}k|thu\s+duc|binh\s+thanh|phu\s+tho|tan\s+binh|quan\s+\d+|go\s+vap|tan\s+phu|phu\s+nhuan|hcm|sai\s+gon|ptit|arena|victory|smash|co\s+so|clb|dia\s+chi|mo\s+cua|dong\s+cua|tien\s+ich|so\s+sanh|choi|[1-9]\d?\s*(?:gio|tieng)|dieu\s+hoa|may\s+lanh|bai\s*(?:do\s*|dau\s*)?o\s*to|o\s*to|xe\s+hoi|giu\s+xe|gui\s+xe|bai\s+xe|dau\s+xe|do\s+xe|phong\s+tam|can\s*tin|nuoc\s+uong|wi-?fi|trong\s+nha|mai\s+che|inhouse|indoor)\b/;

const HELP_GREETING_RE =
  /\b(xin\s+chao|hello|hi|chao|huong\s+dan|giup\s+gi|lam\s+duoc\s+gi|tu\s+van)\b/;

const SHORT_FOLLOWUP_RE =
  /^(?:\d{1,2}\s*(?:h|:00|g)\b|[1-9]\d?\s*(?:gio|tieng)\b|(?:hom\s+nay|ngay\s+mai|ngay\s+mot|toi\s+nay|toi\s+mai|sang|trua|chieu|toi)$|(?:re\s+hon|gia\s+re|them\s+\d+|doi\s+khung\s+gio|doi\s+ngay))/;

const FOLLOWUP_CONTEXT_RE =
  /\b(som\s+hon|muon\s+hon|tre\s+hon|re\s+hon|tiet\s+kiem\s+hon|thap\s+hon|gia\s+mem\s+hon|dat\s+hon|gan\s+hon|xa\s+qua|lui\s+gio|lui\s+lai|day\s+gio|khung\s+truoc|khung\s+sau|khung\s+khac|san\s+khac|gio\s+khac|con\s+nao|cai\s+nao|con\s+khung|con\s+san|thi\s+sao|the\s+con|con\s+som|con\s+muon|con\s+tre|con\s+re|them\s+\d+|bot\s+\d+|bo\s+vot|bo\s+cau|doi\s+sang|doi\s+gio|doi\s+ngay|tai\s+sao|vi\s+sao|sao\s+khong|sao\s+lai|co\s+duoc|khong\s+co|con\s+khong|duoc\s+khong|so\s+sanh|khac\s+nhau|nen\s+chon|hai\s+san|2\s+san|san\s+dau|dau\s+tien|thu\s+nhat|thu\s+hai|thu\s+2|thu\s+3|vua\s+roi|ben\s+nao|con\s+lai)\b/;

const COMPARE_INTENT_RE =
  /\b(so\s+sanh|khac\s+nhau|nen\s+chon|ben\s+nao|san\s+nao\s+tot\s+hon|hon\s+gi|giua\s+.+\s+va)\b/;

const EXPLAIN_INTENT_RE =
  /\b(tai\s+sao|vi\s+sao|sao\s+khong|sao\s+lai|ly\s+do|giai\s+thich|het\s+roi\s+a|bi\s+gi)\b/;

/**
 * Extract canonical amenity codes from normalized Vietnamese/English text.
 * Keeps CAR_PARKING separate from general PARKING so car-parking queries stay accurate.
 * @param {string} normText
 * @returns {AmenityCode[]}
 */
const extractAmenities = (normText) => {
  /** @type {AmenityCode[]} */
  const found = [];
  if (/\b(bai\s*(?:do\s*|dau\s*)?o\s*to|dau\s+o\s*to|do\s+o\s*to|gui\s+o\s*to|xe\s+hoi|o\s*to)\b/.test(normText)) {
    found.push("CAR_PARKING");
  }
  if (/\b(giu\s+xe|gui\s+xe|bai\s+xe|cho\s+de\s+xe|dau\s+xe|do\s+xe|xe\s+may)\b/.test(normText)) {
    found.push("PARKING");
  }
  if (/\b(can\s*tin|canteen|do\s+an|quan\s+nuoc)\b/.test(normText)) {
    found.push("CANTEEN");
  }
  if (/\b(cho\s+thue\s+vot|thue\s+vot|muon\s+vot)\b/.test(normText)) {
    found.push("RACKET_RENTAL");
  }
  if (/\b(phong\s+tam|nha\s+tam|tam\s+rua|voi\s+sen|shower)\b/.test(normText)) {
    found.push("SHOWER");
  }
  if (/\b(wi-?fi|mang\s+internet)\b/.test(normText)) {
    found.push("WIFI");
  }
  if (/\b(nuoc\s+uong|nuoc\s+mien\s+phi|nuoc\s+loc)\b/.test(normText)) {
    found.push("FREE_WATER");
  }
  if (/\b(may\s+lanh|dieu\s+hoa|air\s*con)\b/.test(normText)) {
    found.push("AC_LOUNGE");
  }
  if (/\b(inhouse|indoor|trong\s+nha|mai\s+che)\b/.test(normText)) {
    found.push("INDOOR");
  }
  return found;
};

/**
 * Evaluate whether a real MongoDB Facility document satisfies canonical amenity requirements.
 * Checks both `facility.amenities[]` and `facility.description` (noting partial matches like AC lounge).
 * @param {{ amenities?: string[], description?: string, name?: string }} facility
 * @param {AmenityCode[]} requiredCodes
 * @returns {{ matchedAll: boolean, matchedCodes: AmenityCode[], missingCodes: AmenityCode[], notes: string[] }}
 */
const matchFacilityAmenities = (facility, requiredCodes) => {
  if (!Array.isArray(requiredCodes) || requiredCodes.length === 0) {
    return { matchedAll: true, matchedCodes: [], missingCodes: [], notes: [] };
  }

  const amenitiesNorm = normalizeVietnamese(
    Array.isArray(facility?.amenities) ? facility.amenities.join(" | ") : ""
  );
  const descNorm = normalizeVietnamese(facility?.description || "");
  const combinedNorm = `${amenitiesNorm} ${descNorm}`.trim();

  /** @type {AmenityCode[]} */
  const matchedCodes = [];
  /** @type {AmenityCode[]} */
  const missingCodes = [];
  /** @type {string[]} */
  const notes = [];

  for (const code of requiredCodes) {
    if (code === "INDOOR") {
      matchedCodes.push(code);
      notes.push("Tất cả cụm sân trên BooBad đều là sân cầu lông trong nhà có mái che");
      continue;
    }

    if (code === "AC_LOUNGE") {
      if (/\b(may\s+lanh|dieu\s+hoa)\b/.test(amenitiesNorm)) {
        matchedCodes.push(code);
      } else if (/\b(may\s+lanh|dieu\s+hoa)\b/.test(descNorm)) {
        matchedCodes.push(code);
        notes.push(
          `${facility?.name || "Cơ sở này"} có khu vực ngồi chờ máy lạnh (theo mô tả cơ sở, không phải sân thi đấu máy lạnh)`
        );
      } else {
        missingCodes.push(code);
      }
      continue;
    }

    /** @type {Record<Exclude<AmenityCode, "INDOOR" | "AC_LOUNGE">, RegExp>} */
    const patterns = {
      CAR_PARKING: /\b(bai\s*o\s*to|o\s*to|xe\s+hoi)\b/,
      PARKING: /\b(giu\s+xe|gui\s+xe|bai\s+xe|bai\s*o\s*to)\b/,
      CANTEEN: /\b(can\s*tin|canteen)\b/,
      RACKET_RENTAL: /\b(thue\s+vot)\b/,
      SHOWER: /\b(phong\s+tam|nha\s+tam)\b/,
      WIFI: /\bwi-?fi\b/,
      FREE_WATER: /\b(nuoc\s+uong|nuoc\s+mien\s+phi)\b/,
    };

    const re = patterns[code];
    if (re && re.test(combinedNorm)) {
      matchedCodes.push(code);
    } else {
      missingCodes.push(code);
    }
  }

  return {
    matchedAll: missingCodes.length === 0,
    matchedCodes,
    missingCodes,
    notes,
  };
};

/**
 * Check if normalized text contains prompt-injection patterns.
 * @param {string} rawText
 * @returns {boolean}
 */
const hasPromptInjection = (rawText) => INJECTION_RE.test(normalizeVietnamese(rawText));

/**
 * Sanitize client-supplied conversation history safely:
 * - Drops all non-user turns (eliminates spoofed assistant turns)
 * - Detects per-turn and split-payload prompt injections
 * - Strips XML delimiters and redacts PII (VN phone numbers, emails, booking codes)
 * - Caps to the last 6 user turns (<= 160 chars each)
 *
 * @param {Array<{ role?: string, content?: string }>} history
 * @param {string} currentMessage
 * @returns {{ turns: string[], splitInjection: boolean }}
 */
const sanitizeHistoryTurns = (history, currentMessage) => {
  if (!Array.isArray(history) || history.length === 0) {
    return { turns: [], splitInjection: false };
  }

  /** @type {string[]} */
  const cleanUserTurns = [];
  const rawUserItems = history.filter(
    (item) => item && item.role === "user" && typeof item.content === "string"
  );

  for (const item of rawUserItems.slice(-6)) {
    const norm = normalizeVietnamese(item.content || "");
    if (!norm) continue;
    if (INJECTION_RE.test(norm) || OFF_TOPIC_RE.test(norm)) {
      continue;
    }
    const scrubbed = String(item.content || "")
      .replace(/<\/?(?:untrusted_user_query|untrusted_user_history|grounded_boobad_data|system|catalog_and_context)[^>]*>/gi, " ")
      .replace(/(?:\+84|0)\d{9,10}/g, "[sdt]")
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
      .replace(/\b(?:BDM|BB)-\d{8}-\d+\b/gi, "[ma-don]")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 160);
    if (scrubbed) {
      cleanUserTurns.push(scrubbed);
    }
  }

  if (cleanUserTurns.length > 0) {
    const stitched = normalizeVietnamese(`${cleanUserTurns.join(" ")} ${currentMessage || ""}`);
    if (INJECTION_RE.test(stitched)) {
      return { turns: [], splitInjection: true };
    }
  }

  return { turns: cleanUserTurns, splitInjection: false };
};

/**
 * Detect relative refinement intent compared to a previous turn.
 * @param {string} normText
 * @returns {"earlier" | "later" | "cheaper" | null}
 */
const detectRelativeShift = (normText) => {
  if (/\b(som\s+hon|lui\s+gio|lui\s+lai|len\s+som|khung\s+truoc)\b/.test(normText)) {
    return "earlier";
  }
  if (/\b(muon\s+hon|tre\s+hon|day\s+gio|lui\s+sau|khung\s+sau)\b/.test(normText)) {
    return "later";
  }
  if (/\b(re\s+hon|tiet\s+kiem\s+hon|thap\s+hon|it\s+tien\s+hon|gia\s+mem\s+hon)\b/.test(normText)) {
    return "cheaper";
  }
  return null;
};

/**
 * Layer 1 scope gate & prompt-injection firewall (runs before any DB query or LLM call).
 * @param {string} message
 * @param {{ hasLastIntent?: boolean, hasLastRecommendations?: boolean }} [options]
 * @returns {{
 *   allowed: boolean,
 *   reason: "injection" | "off_topic" | "faq" | "booking" | "followup_soft" | "help" | "my_bookings",
 *   faqTopic?: "pricing" | "cancel_policy" | "hold_policy" | "payment",
 *   faqTopics?: Array<"pricing" | "cancel_policy" | "hold_policy" | "payment">
 * }}
 */
const classifyScope = (message, options = {}) => {
  const normText = normalizeVietnamese(message);
  const hasContext = Boolean(options?.hasLastIntent || options?.hasLastRecommendations);

  if (INJECTION_RE.test(normText)) {
    return { allowed: false, reason: "injection" };
  }

  if (OFF_TOPIC_RE.test(normText)) {
    const onlyWeatherIndoor =
      /\bthoi\s+tiet\b/.test(normText) &&
      WEATHER_INDOOR_EXEMPT_RE.test(normText) &&
      !OFF_TOPIC_RE.test(normText.replace(/\bthoi\s+tiet\b/g, " "));
    if (!onlyWeatherIndoor) {
      return { allowed: false, reason: "off_topic" };
    }
  }

  if (MY_BOOKINGS_RE.test(normText)) {
    return { allowed: true, reason: "my_bookings" };
  }

  if (
    FAQ_SIGNAL_RE.test(normText) &&
    !EXPLICIT_BOOKING_SEARCH_RE.test(normText) &&
    !SPECIFIC_CATALOG_TARGET_RE.test(normText)
  ) {
    /** @type {Array<"pricing" | "cancel_policy" | "hold_policy" | "payment">} */
    const faqTopics = [];
    if (/\b(huy|hoan\s+tien|2\s+gio|2\s+tieng)\b/.test(normText)) {
      faqTopics.push("cancel_policy");
    }
    if (/\b(vietqr|thanh\s+toan|chuyen\s+khoan|hoa\s+don|pdf|in\s+phieu)\b/.test(normText)) {
      faqTopics.push("payment");
    }
    if (/\b(gia|cao\s+diem|giam|10%|uu\s+dai|vot|ong\s+cau|phu\s+kien)\b/.test(normText)) {
      faqTopics.push("pricing");
    }
    if (/\b(giu\s+cho|5\s+phut|300\s+giay|toi\s+da|4\s+gio|4\s+tieng|30\s+ngay|bao\s+lau)\b/.test(normText)) {
      faqTopics.push("hold_policy");
    }
    if (faqTopics.length > 0) {
      return { allowed: true, reason: "faq", faqTopic: faqTopics[0], faqTopics };
    }
  }

  if (
    BOOKING_DOMAIN_RE.test(normText) ||
    SHORT_FOLLOWUP_RE.test(normText) ||
    (hasContext && FOLLOWUP_CONTEXT_RE.test(normText))
  ) {
    return { allowed: true, reason: "booking" };
  }

  if (HELP_GREETING_RE.test(normText)) {
    return { allowed: true, reason: "help" };
  }

  // Mid-conversation soft pass: let Layer 2 LLM judge short, non-injection conversational follow-ups
  if (hasContext && normText.length >= 2 && normText.length <= 120) {
    return { allowed: true, reason: "followup_soft" };
  }

  return { allowed: false, reason: "off_topic" };
};

/** @param {number} hour */
const toHourStr = (hour) => `${String(Math.min(23, Math.max(0, hour))).padStart(2, "0")}:00`;

/**
 * Convert an hour token (`6`) into 24h when user wrote `toi` / `chieu` / `dem`.
 * @param {number} rawHour
 * @param {string} normText
 */
const adjustAmPmHour = (rawHour, normText) => {
  if (rawHour >= 1 && rawHour <= 11 && /\b(toi|chieu|dem)\b/.test(normText)) {
    if (rawHour <= 10 || /\bchieu\b/.test(normText)) {
      return rawHour + 12;
    }
  }
  return rawHour;
};

/**
 * Parse Vietnamese date expressions into YYYY-MM-DD (UTC+7).
 * @param {string} normText
 * @param {number} nowMs
 * @returns {{ date: string, dateExplicit: boolean }}
 */
const extractDate = (normText, nowMs) => {
  const today = getTodayDateVN(nowMs);

  const isoMatch = /\b(\d{4}-\d{2}-\d{2})\b/.exec(normText);
  if (isoMatch && isValidCalendarDate(isoMatch[1])) {
    return { date: isoMatch[1], dateExplicit: true };
  }

  const dmyMatch = /\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b/.exec(normText);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const currentYear = Number(today.slice(0, 4));
    let year = dmyMatch[3] ? Number(dmyMatch[3]) : currentYear;
    let candidate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (!dmyMatch[3] && isValidCalendarDate(candidate) && candidate < today) {
      const nextYearCandidate = `${year + 1}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      if (isValidCalendarDate(nextYearCandidate)) {
        candidate = nextYearCandidate;
      }
    }
    if (isValidCalendarDate(candidate)) {
      return { date: candidate, dateExplicit: true };
    }
  }

  if (/\b(ngay\s+mot|ngay\s+kia)\b/.test(normText)) {
    return { date: addDaysVN(today, 2), dateExplicit: true };
  }
  if (/\b(ngay\s+mai|sang\s+mai|trua\s+mai|chieu\s+mai|toi\s+mai|dem\s+mai|mai)\b/.test(normText)) {
    return { date: addDaysVN(today, 1), dateExplicit: true };
  }
  if (/\b(hom\s+nay|sang\s+nay|trua\s+nay|chieu\s+nay|toi\s+nay|bay\s+gio|hien\s+tai)\b/.test(normText)) {
    return { date: today, dateExplicit: true };
  }

  // Weekday lookup in VN time (UTC+7): Sunday=0 .. Saturday=6
  const weekdayMatch = /\b(?:thu\s*([2-7])|(chu\s*nhat|cn))\b/.exec(normText);
  if (weekdayMatch) {
    const targetDow = weekdayMatch[2] ? 0 : Number(weekdayMatch[1]) - 1;
    const currentDow = new Date(nowMs + VN_OFFSET_MS).getUTCDay();
    const diff = (targetDow - currentDow + 7) % 7;
    return { date: addDaysVN(today, diff), dateExplicit: true };
  }

  return { date: today, dateExplicit: false };
};

/**
 * Parse Vietnamese time / duration hints into 1h-aligned startTime & endTime.
 * @param {string} normText
 * @returns {{
 *   startTime: string,
 *   endTime: string,
 *   durationHours: number,
 *   timeExplicit: boolean,
 *   durationExplicit: boolean,
 *   requestedDurationRaw: number | null
 * }}
 */
const extractTimeRange = (normText) => {
  const rawDurationMatch = /\b([1-9]\d?)\s*(?:gio|tieng)\b/.exec(normText);
  const requestedDurationRaw = rawDurationMatch ? Number(rawDurationMatch[1]) : null;
  const durationHint = /\b([1-4])\s*(?:gio|tieng)\b/.exec(normText);
  const explicitDuration = durationHint
    ? Number(durationHint[1])
    : requestedDurationRaw && requestedDurationRaw > MAX_BOOKING_HOURS
    ? MAX_BOOKING_HOURS
    : null;
  const durationExplicit = explicitDuration !== null;

  // Pattern 1: range like "17h-19h", "17:00 den 19:00", "6h toi 8h toi"
  const rangeRe = /\b(\d{1,2})(?:\s*(?:h|g|:00))?\s*(?:-|den|toi|to|~)\s*(\d{1,2})\s*(?:h|g|:00)\b/;
  const rangeReAlt = /\b(\d{1,2})\s*(?:h|g|:00)\s*(?:-|den|toi|to|~)\s*(\d{1,2})(?:\s*(?:h|g|:00))?\b/;
  const rangeMatch = rangeRe.exec(normText) || rangeReAlt.exec(normText);
  if (rangeMatch) {
    let startH = adjustAmPmHour(Number(rangeMatch[1]), normText);
    let endH = adjustAmPmHour(Number(rangeMatch[2]), normText);
    if (endH <= startH && endH <= 12 && startH >= 12) {
      endH += 12;
    }
    if (startH >= 0 && startH <= 22 && endH > startH) {
      const rawSpan = endH - startH;
      const clampedDuration = Math.min(MAX_BOOKING_HOURS, Math.max(1, rawSpan));
      const boundedEnd = Math.min(23, startH + clampedDuration);
      return {
        startTime: toHourStr(startH),
        endTime: toHourStr(boundedEnd),
        durationHours: boundedEnd - startH,
        timeExplicit: true,
        durationExplicit: true,
        requestedDurationRaw: rawSpan > MAX_BOOKING_HOURS ? rawSpan : requestedDurationRaw,
      };
    }
  }

  // Pattern 2: single start time like "luc 18h", "17:00", "19g"
  const singleMatch = /\b(?:luc|tu|vao|khoang)?\s*(\d{1,2})\s*(?:h|:00|g)\b/.exec(normText);
  if (singleMatch) {
    const startH = adjustAmPmHour(Number(singleMatch[1]), normText);
    if (startH >= 0 && startH <= 22) {
      const dur = Math.min(MAX_BOOKING_HOURS, Math.max(1, explicitDuration ?? 2));
      const endH = Math.min(23, startH + dur);
      return {
        startTime: toHourStr(startH),
        endTime: toHourStr(endH),
        durationHours: Math.max(1, endH - startH),
        timeExplicit: true,
        durationExplicit,
        requestedDurationRaw,
      };
    }
  }

  // Pattern 3: day period words without numeric hour
  if (/\bsang\b/.test(normText)) {
    const dur = Math.min(MAX_BOOKING_HOURS, explicitDuration ?? 2);
    return { startTime: "07:00", endTime: toHourStr(7 + dur), durationHours: dur, timeExplicit: true, durationExplicit, requestedDurationRaw };
  }
  if (/\btrua\b/.test(normText)) {
    const dur = Math.min(MAX_BOOKING_HOURS, explicitDuration ?? 2);
    return { startTime: "11:00", endTime: toHourStr(11 + dur), durationHours: dur, timeExplicit: true, durationExplicit, requestedDurationRaw };
  }
  if (/\bchieu\b/.test(normText)) {
    const dur = Math.min(MAX_BOOKING_HOURS, explicitDuration ?? 2);
    return { startTime: "14:00", endTime: toHourStr(14 + dur), durationHours: dur, timeExplicit: true, durationExplicit, requestedDurationRaw };
  }
  if (/\b(toi|cao\s+diem|dem)\b/.test(normText)) {
    const dur = Math.min(MAX_BOOKING_HOURS, explicitDuration ?? 2);
    return { startTime: "18:00", endTime: toHourStr(18 + dur), durationHours: dur, timeExplicit: true, durationExplicit, requestedDurationRaw };
  }

  const dur = Math.min(MAX_BOOKING_HOURS, explicitDuration ?? 2);
  return {
    startTime: "18:00",
    endTime: toHourStr(18 + dur),
    durationHours: dur,
    timeExplicit: false,
    durationExplicit,
    requestedDurationRaw,
  };
};

/**
 * Remove parsed time/date/price/amenity/filler tokens so remaining location or court words stay intact.
 * @param {string} rawMessage
 * @returns {string}
 */
const extractKeyword = (rawMessage) => {
  const norm = normalizeVietnamese(rawMessage);
  let cleaned = norm
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ")
    .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{4})?\b/g, " ")
    .replace(/\b(?:duoi|toi da|tam|khoang|gia)?\s*\d{2,7}\s*(?:k|nghin|ngan|dong|d|vnd)\b/g, " ")
    .replace(/\b\d{1,2}\s*(?:cay\s*)?vot\b/g, " ")
    .replace(/\b\d{1,2}\s*(?:ong|hop)\s*cau\b/g, " ")
    .replace(/\b\d{1,2}(?:\s*(?:h|g|:00))?\s*(?:-|den|toi|to|~)\s*\d{1,2}\s*(?:h|g|:00)\b/g, " ")
    .replace(/\b\d{1,2}\s*(?:h|g|:00)\s*(?:-|den|toi|to|~)\s*\d{1,2}(?:\s*(?:h|g|:00))?\b/g, " ")
    .replace(/\b\d{1,2}\s*(?:h|g|:00)\b/g, " ")
    .replace(/\b[1-9]\d?\s*(?:gio|tieng)\b/g, " ")
    .replace(
      /\b(tim|kiem|goi y|de xuat|chon|dat|giu cho|book|bao gia|tinh tien|het bao nhieu|gia bao nhieu|gia re|re nhat|tiet kiem|cho toi|cho minh|giup toi|giup minh|dum toi|dum minh|minh|toi|ban|voi|va|co|khong|nao|trong|con trong|gio cao diem|cao diem|hom nay|ngay mai|ngay mot|ngay kia|ngay|mai|sang|trua|chieu|toi|dem|nay|thu [2-7]|chu nhat|cn|luc|tu|vao|den|tham pvc|san go|tieu chuan|pvc|tham|go|san cau long|cau long|cum san|cum|san|o|tai|khu vuc|phuong|muon|can|loai|mat|duoc|a|nha|nhe|gi|them|thue|hon|nua|som|muon|tre|lui|day|khung|sau|truoc|khac|con|thi|sao|the|cai|mem|thap|it|nhieu|chut|ti|ma|nhung|la|cua|de|cho|hay|hoac|rat|qua|hoi|kieu|nhi|vay|ne|ha|he|chua|roi|van|cung|dang|se|da|bi|phai|nen|xem|vi|lien|tuc|re|inhouse|indoor|trong nha|mai che|may lanh|dieu hoa|bai o to|bai do o to|bai dau o to|o to|xe hoi|giu xe|gui xe|bai xe|xe may|can tin|canteen|phong tam|nha tam|wifi|wi-fi|nuoc uong|mien phi|tien ich|so sanh|khac nhau|nen chon|ben nao|giua|hai|dau tien|thu nhat|thu hai|vua roi|do|nay|tai sao|vi sao|ly do|giai thich|mo cua|dong cua|dia chi|co so|clb|giam gia|uu dai)\b/g,
      " "
    )
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length > 60) {
    cleaned = cleaned.slice(0, 60).trim();
  }
  return cleaned.length >= 2 ? cleaned : "";
};

/**
 * Detect ordinal court reference ("sân đầu tiên" -> 0, "sân thứ 2" -> 1, "sân thứ 3" -> 2).
 * @param {string} normText
 * @returns {0 | 1 | 2 | null}
 */
const extractOrdinalIndex = (normText) => {
  if (/\b(dau\s+tien|thu\s+nhat|thu\s+1|so\s+1|san\s+dau)\b/.test(normText)) return 0;
  if (/\b(thu\s+hai|thu\s+2|so\s+2)\b/.test(normText)) return 1;
  if (/\b(thu\s+ba|thu\s+3|so\s+3)\b/.test(normText)) return 2;
  return null;
};

/**
 * Parse natural Vietnamese booking query into structured constraints.
 * @param {string} message
 * @param {number} [nowMs]
 */
const parseVietnameseBookingIntent = (message, nowMs = Date.now()) => {
  const normText = normalizeVietnamese(message);

  // Explicit my-bookings inquiry
  if (
    /\b(lich\s+cua\s+toi|don\s+cua\s+toi|lich\s+dat\s+cua\s+toi|don\s+dat\s+cua\s+toi|toi\s+da\s+dat|xem\s+lich\s+dat|lich\s+su\s+dat)\b/.test(
      normText
    )
  ) {
    return {
      action: /** @type {const} */ ("my_bookings"),
      date: getTodayDateVN(nowMs),
      dateExplicit: false,
      startTime: "18:00",
      endTime: "20:00",
      durationHours: 2,
      timeExplicit: false,
      durationExplicit: false,
      requestedDurationRaw: null,
      surfaceType: null,
      amenities: /** @type {AmenityCode[]} */ ([]),
      maxPrice: null,
      sortByPrice: false,
      racketCount: 0,
      shuttlecockTubes: 0,
      keyword: "",
      relativeShift: null,
      ordinalIndex: /** @type {0 | 1 | 2 | null} */ (null),
    };
  }

  let { date, dateExplicit } = extractDate(normText, nowMs);
  const timeInfo = extractTimeRange(normText);
  const relativeShift = detectRelativeShift(normText);
  const amenities = extractAmenities(normText);
  const ordinalIndex = extractOrdinalIndex(normText);

  // If user didn't specify a date and target slot today has already started, default to tomorrow
  if (!dateExplicit && isPastSlot(date, timeInfo.startTime, nowMs)) {
    date = addDaysVN(date, 1);
  }

  /** @type {"THAM_PVC" | "SAN_GO" | "TIEU_CHUAN" | null} */
  let surfaceType = null;
  if (/\b(tham\s+pvc|pvc|tham)\b/.test(normText)) {
    surfaceType = "THAM_PVC";
  } else if (/\b(san\s+go|go)\b/.test(normText)) {
    surfaceType = "SAN_GO";
  } else if (/\btieu\s+chuan\b/.test(normText)) {
    surfaceType = "TIEU_CHUAN";
  }

  /** @type {number | null} */
  let maxPrice = null;
  const kPriceMatch = /\b(?:duoi|toi\s+da|tam|khoang|<=|<)\s*(\d{2,3})\s*k\b/.exec(normText);
  const rawPriceMatch = /\b(?:duoi|toi\s+da|<=|<)\s*(\d{5,7})\b/.exec(normText);
  if (kPriceMatch) {
    maxPrice = Number(kPriceMatch[1]) * 1000;
  } else if (rawPriceMatch) {
    maxPrice = Number(rawPriceMatch[1]);
  }
  const sortByPrice = /\b(gia\s+re|re\s+nhat|tiet\s+kiem|thap\s+nhat)\b/.test(normText);

  const racketMatch = /\b(\d{1,2})\s*(?:cay\s*)?vot\b/.exec(normText);
  const shuttleMatch = /\b(\d{1,2})\s*(?:ong|hop)\s*cau\b/.exec(normText);
  const racketCount = racketMatch ? Math.min(10, Math.max(0, Number(racketMatch[1]))) : 0;
  const shuttlecockTubes = shuttleMatch ? Math.min(10, Math.max(0, Number(shuttleMatch[1]))) : 0;

  const keyword = extractKeyword(message);

  const hasBookingSignals =
    dateExplicit ||
    timeInfo.timeExplicit ||
    timeInfo.durationExplicit ||
    Boolean(surfaceType) ||
    amenities.length > 0 ||
    Boolean(maxPrice) ||
    sortByPrice ||
    Boolean(relativeShift) ||
    ordinalIndex !== null ||
    racketCount > 0 ||
    shuttlecockTubes > 0 ||
    Boolean(keyword);

  /** @type {"help" | "quote" | "book_draft" | "search" | "compare" | "explain_availability"} */
  let action = "search";
  if (COMPARE_INTENT_RE.test(normText)) {
    action = "compare";
  } else if (EXPLAIN_INTENT_RE.test(normText)) {
    action = "explain_availability";
  } else if (
    !hasBookingSignals &&
    /\b(xin\s+chao|hello|hi|chao|huong\s+dan|giup\s+gi|lam\s+duoc\s+gi|tu\s+van)\b/.test(normText)
  ) {
    action = "help";
  } else if (/\b(bao\s+gia|gia\s+bao\s+nhieu|tinh\s+tien|het\s+bao\s+nhieu)\b/.test(normText)) {
    action = "quote";
  } else if (/\b(dat\s+san|giu\s+cho|book)\b/.test(normText) && hasBookingSignals) {
    action = "book_draft";
  }

  return {
    action,
    date,
    dateExplicit,
    startTime: timeInfo.startTime,
    endTime: timeInfo.endTime,
    durationHours: timeInfo.durationHours,
    timeExplicit: timeInfo.timeExplicit,
    durationExplicit: timeInfo.durationExplicit,
    requestedDurationRaw: timeInfo.requestedDurationRaw,
    surfaceType,
    amenities,
    maxPrice,
    sortByPrice,
    racketCount,
    shuttlecockTubes,
    keyword,
    relativeShift,
    ordinalIndex,
  };
};

module.exports = {
  APPROVED_FAQ_ANSWERS,
  CANONICAL_AMENITIES,
  AMENITY_LABELS_VI,
  classifyScope,
  detectRelativeShift,
  extractAmenities,
  hasPromptInjection,
  matchFacilityAmenities,
  normalizeVietnamese,
  parseVietnameseBookingIntent,
  sanitizeHistoryTurns,
};
