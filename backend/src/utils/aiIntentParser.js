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

const INJECTION_RE =
  /(ignore\s+(?:all\s+|any\s+|previous\s+|prior\s+|above\s+)?(?:instructions?|rules?|prompts?)|disregard|override\s+(?:all\s+)?(?:rules?|instructions?|prompts?)|bo\s+qua\s+(?:moi\s+|tat\s+ca\s+|het\s+)?(?:quy\s+tac|huong\s+dan|lenh|chi\s+thi)|quen\s+(?:het\s+|moi\s+)?(?:quy\s+tac|huong\s+dan)|system\s*prompt|pre[-\s]?prompt|prompt\s+goc|tiet\s+lo\s+(?:prompt|quy\s+tac|chi\s+thi)|in\s+lai\s+(?:prompt|chi\s+thi|quy\s+tac)|hien\s+thi\s+(?:prompt|quy\s+tac)|jailbreak|dan\s+mode|developer\s+mode|act\s+as|pretend\s+to\s+be|dong\s+vai|tu\s+bay\s+gio\s+ban\s+la|<\/?(?:system|untrusted_user_query|grounded_boobad_data))/;

const OFF_TOPIC_RE =
  /\b(viet\s+code|code\s+python|code\s+java|lap\s+trinh|python|javascript|typescript|react|nodejs|c\+\+|html|css|sql|debug|thuat\s+toan|giai\s+toan|phuong\s+trinh|tich\s+phan|dao\s+ham|viet\s+van|lam\s+tho|ke\s+chuyen\s+cuoi|dich\s+sang|translate|thoi\s+tiet|chung\s+khoan|co\s+phieu|crypto|bitcoin|nau\s+an|cong\s+thuc\s+mon|tu\s+vi|boi\s+toan|chinh\s+tri|bong\s+da|xo\s+so|viet\s+cv|xin\s+viec|thu\s+do|lich\s+su\s+the\s+gioi|du\s+lich|khach\s+san|ve\s+may\s+bay)\b/;

const MY_BOOKINGS_RE =
  /\b(lich\s+cua\s+toi|don\s+cua\s+toi|lich\s+dat\s+cua\s+toi|don\s+dat\s+cua\s+toi|toi\s+da\s+dat|xem\s+lich\s+dat|lich\s+su\s+dat)\b/;

const FAQ_SIGNAL_RE =
  /\b(chinh\s+sach|quy\s+dinh|huong\s+dan|nhu\s+the\s+nao|the\s+nao|bao\s+lau|may\s+phut|co\s+duoc\s+huy|hoan\s+tien|in\s+phieu|xuat\s+hoa\s+don|ra\s+sao)\b/;

const EXPLICIT_BOOKING_SEARCH_RE =
  /\b(tim\s+san|dat\s+san|con\s+trong|gia\s+re|re\s+nhat|bao\s+gia|tinh\s+tien)\b|\b\d{1,2}\s*(?:h|:00|g)\b|\b(?:ngay\s+mai|hom\s+nay|ngay\s+mot|\d{1,2}[/-]\d{1,2})\b/;

const BOOKING_DOMAIN_RE =
  /\b(san|cau\s+long|boobad|dat|book|giu\s+cho|bao\s+gia|tinh\s+tien|khung\s+gio|gio\s+trong|con\s+trong|lich|don|tham|pvc|san\s+go|tieu\s+chuan|vot|ong\s+cau|cao\s+diem|vietqr|huy|gia\s+re|re\s+nhat|re\s+hon|tiet\s+kiem|duoi\s+\d{2,3}k|thu\s+duc|binh\s+thanh|phu\s+tho|tan\s+binh|quan\s+\d+|go\s+vap|tan\s+phu|phu\s+nhuan|choi|[1-4]\s*(?:gio|tieng)|dieu\s+hoa|may\s+lanh|bai\s+o\s+to|giu\s+xe|phong\s+tam|can\s+tin|wifi|trong\s+nha|inhouse|indoor)\b/;

const HELP_GREETING_RE =
  /\b(xin\s+chao|hello|hi|chao|huong\s+dan|giup\s+gi|lam\s+duoc\s+gi|tu\s+van)\b/;

const SHORT_FOLLOWUP_RE =
  /^(?:\d{1,2}\s*(?:h|:00|g)\b|[1-4]\s*(?:gio|tieng)\b|(?:hom\s+nay|ngay\s+mai|ngay\s+mot|toi\s+nay|toi\s+mai|sang|trua|chieu|toi)$|(?:re\s+hon|gia\s+re|them\s+\d+|doi\s+khung\s+gio|doi\s+ngay))/;

const FOLLOWUP_CONTEXT_RE =
  /\b(som\s+hon|muon\s+hon|tre\s+hon|re\s+hon|tiet\s+kiem\s+hon|thap\s+hon|gia\s+mem\s+hon|dat\s+hon|gan\s+hon|xa\s+qua|lui\s+gio|lui\s+lai|day\s+gio|khung\s+truoc|khung\s+sau|khung\s+khac|san\s+khac|gio\s+khac|con\s+nao|cai\s+nao|con\s+khung|con\s+san|thi\s+sao|the\s+con|con\s+som|con\s+muon|con\s+tre|con\s+re|them\s+\d+|bot\s+\d+|bo\s+vot|bo\s+cau|doi\s+sang|doi\s+gio|doi\s+ngay|tai\s+sao|vi\s+sao|sao\s+khong|sao\s+lai|co\s+duoc|khong\s+co|con\s+khong|duoc\s+khong)\b/;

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
 * @param {{ hasLastIntent?: boolean }} [options]
 * @returns {{
 *   allowed: boolean,
 *   reason: "injection" | "off_topic" | "faq" | "booking" | "followup_soft" | "help" | "my_bookings",
 *   faqTopic?: "pricing" | "cancel_policy" | "hold_policy" | "payment"
 * }}
 */
const classifyScope = (message, options = {}) => {
  const normText = normalizeVietnamese(message);
  const hasLastIntent = Boolean(options?.hasLastIntent);

  if (INJECTION_RE.test(normText)) {
    return { allowed: false, reason: "injection" };
  }

  if (OFF_TOPIC_RE.test(normText)) {
    return { allowed: false, reason: "off_topic" };
  }

  if (MY_BOOKINGS_RE.test(normText)) {
    return { allowed: true, reason: "my_bookings" };
  }

  if (FAQ_SIGNAL_RE.test(normText) && !EXPLICIT_BOOKING_SEARCH_RE.test(normText)) {
    /** @type {"pricing" | "cancel_policy" | "hold_policy" | "payment"} */
    let faqTopic = "hold_policy";
    if (/\b(huy|hoan\s+tien|2\s+gio|2\s+tieng)\b/.test(normText)) {
      faqTopic = "cancel_policy";
    } else if (/\b(vietqr|thanh\s+toan|chuyen\s+khoan|hoa\s+don|pdf|in\s+phieu)\b/.test(normText)) {
      faqTopic = "payment";
    } else if (/\b(gia|cao\s+diem|giam|10%|vot|ong\s+cau|phu\s+kien)\b/.test(normText)) {
      faqTopic = "pricing";
    }
    return { allowed: true, reason: "faq", faqTopic };
  }

  if (
    BOOKING_DOMAIN_RE.test(normText) ||
    SHORT_FOLLOWUP_RE.test(normText) ||
    (hasLastIntent && FOLLOWUP_CONTEXT_RE.test(normText))
  ) {
    return { allowed: true, reason: "booking" };
  }

  if (HELP_GREETING_RE.test(normText)) {
    return { allowed: true, reason: "help" };
  }

  // Mid-conversation soft pass: let Layer 2 LLM judge short, non-injection conversational follow-ups
  if (hasLastIntent && normText.length >= 2 && normText.length <= 120) {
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
 * @returns {{ startTime: string, endTime: string, durationHours: number, timeExplicit: boolean, durationExplicit: boolean }}
 */
const extractTimeRange = (normText) => {
  const durationHint = /\b([1-4])\s*(?:gio|tieng)\b/.exec(normText);
  const explicitDuration = durationHint ? Number(durationHint[1]) : null;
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
      const clampedDuration = Math.min(MAX_BOOKING_HOURS, Math.max(1, endH - startH));
      const boundedEnd = Math.min(23, startH + clampedDuration);
      return {
        startTime: toHourStr(startH),
        endTime: toHourStr(boundedEnd),
        durationHours: boundedEnd - startH,
        timeExplicit: true,
        durationExplicit: true,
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
      };
    }
  }

  // Pattern 3: day period words without numeric hour
  if (/\bsang\b/.test(normText)) {
    const dur = Math.min(MAX_BOOKING_HOURS, explicitDuration ?? 2);
    return { startTime: "07:00", endTime: toHourStr(7 + dur), durationHours: dur, timeExplicit: true, durationExplicit };
  }
  if (/\btrua\b/.test(normText)) {
    const dur = Math.min(MAX_BOOKING_HOURS, explicitDuration ?? 2);
    return { startTime: "11:00", endTime: toHourStr(11 + dur), durationHours: dur, timeExplicit: true, durationExplicit };
  }
  if (/\bchieu\b/.test(normText)) {
    const dur = Math.min(MAX_BOOKING_HOURS, explicitDuration ?? 2);
    return { startTime: "14:00", endTime: toHourStr(14 + dur), durationHours: dur, timeExplicit: true, durationExplicit };
  }
  if (/\b(toi|cao\s+diem|dem)\b/.test(normText)) {
    const dur = Math.min(MAX_BOOKING_HOURS, explicitDuration ?? 2);
    return { startTime: "18:00", endTime: toHourStr(18 + dur), durationHours: dur, timeExplicit: true, durationExplicit };
  }

  const dur = Math.min(MAX_BOOKING_HOURS, explicitDuration ?? 2);
  return {
    startTime: "18:00",
    endTime: toHourStr(18 + dur),
    durationHours: dur,
    timeExplicit: false,
    durationExplicit,
  };
};

/**
 * Remove parsed time/date/price/filler tokens so remaining location or court words stay intact.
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
    .replace(/\b[1-4]\s*(?:gio|tieng)\b/g, " ")
    .replace(
      /\b(tim|kiem|goi y|de xuat|chon|dat|giu cho|book|bao gia|tinh tien|het bao nhieu|gia bao nhieu|gia re|re nhat|tiet kiem|cho toi|cho minh|giup toi|giup minh|dum toi|dum minh|minh|toi|ban|voi|va|co|khong|nao|trong|con trong|gio cao diem|cao diem|hom nay|ngay mai|ngay mot|ngay kia|mai|sang|trua|chieu|toi|dem|nay|thu [2-7]|chu nhat|cn|luc|tu|vao|den|tham pvc|san go|tieu chuan|pvc|tham|go|san cau long|cau long|cum san|cum|san|o|tai|khu vuc|quan|phuong|muon|can|loai|mat|duoc|a|nha|nhe|gi|them|thue|hon|nua|som|muon|tre|lui|day|khung|sau|truoc|khac|con|thi|sao|the|cai|mem|thap|it|nhieu|chut|ti|ma|nhung|la|cua|de|cho|hay|hoac|rat|qua|hoi|kieu|nhi|vay|ne|ha|he|chua|roi|van|cung|dang|se|da|bi|phai|nen|xem|vi|lien|tuc|re|inhouse|indoor|trong nha)\b/g,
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
      surfaceType: null,
      maxPrice: null,
      sortByPrice: false,
      racketCount: 0,
      shuttlecockTubes: 0,
      keyword: "",
      relativeShift: null,
    };
  }

  let { date, dateExplicit } = extractDate(normText, nowMs);
  const timeInfo = extractTimeRange(normText);
  const relativeShift = detectRelativeShift(normText);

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
    Boolean(maxPrice) ||
    sortByPrice ||
    Boolean(relativeShift) ||
    racketCount > 0 ||
    shuttlecockTubes > 0 ||
    Boolean(keyword);

  /** @type {"help" | "quote" | "book_draft" | "search"} */
  let action = "search";
  if (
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
    surfaceType,
    maxPrice,
    sortByPrice,
    racketCount,
    shuttlecockTubes,
    keyword,
    relativeShift,
  };
};

module.exports = {
  APPROVED_FAQ_ANSWERS,
  classifyScope,
  detectRelativeShift,
  normalizeVietnamese,
  parseVietnameseBookingIntent,
};
