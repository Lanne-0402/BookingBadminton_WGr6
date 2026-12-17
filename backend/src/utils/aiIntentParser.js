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
 * Strip Vietnamese accents and lowercase text for deterministic intent matching.
 * @param {string} input
 * @returns {string}
 */
const normalizeVietnamese = (input) =>
  String(input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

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
 * @returns {{ startTime: string, endTime: string, durationHours: number, timeExplicit: boolean }}
 */
const extractTimeRange = (normText) => {
  const durationHint = /\b([1-4])\s*(?:gio|tieng)\b/.exec(normText);
  const explicitDuration = durationHint ? Number(durationHint[1]) : null;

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
      };
    }
  }

  // Pattern 3: day period words without numeric hour
  if (/\bsang\b/.test(normText)) {
    const dur = Math.min(MAX_BOOKING_HOURS, explicitDuration ?? 2);
    return { startTime: "07:00", endTime: toHourStr(7 + dur), durationHours: dur, timeExplicit: true };
  }
  if (/\btrua\b/.test(normText)) {
    const dur = Math.min(MAX_BOOKING_HOURS, explicitDuration ?? 2);
    return { startTime: "11:00", endTime: toHourStr(11 + dur), durationHours: dur, timeExplicit: true };
  }
  if (/\bchieu\b/.test(normText)) {
    const dur = Math.min(MAX_BOOKING_HOURS, explicitDuration ?? 2);
    return { startTime: "14:00", endTime: toHourStr(14 + dur), durationHours: dur, timeExplicit: true };
  }
  if (/\b(toi|cao\s+diem|dem)\b/.test(normText)) {
    const dur = Math.min(MAX_BOOKING_HOURS, explicitDuration ?? 2);
    return { startTime: "18:00", endTime: toHourStr(18 + dur), durationHours: dur, timeExplicit: true };
  }

  const dur = Math.min(MAX_BOOKING_HOURS, explicitDuration ?? 2);
  return {
    startTime: "18:00",
    endTime: toHourStr(18 + dur),
    durationHours: dur,
    timeExplicit: false,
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
    .replace(/\b\d{1,2}\s*(?:h|g|:00)\s*(?:-|den|toi|to|~)\s*\d{1,2}\s*(?:h|g|:00)?\b/g, " ")
    .replace(/\b\d{1,2}\s*(?:h|g|:00)\b/g, " ")
    .replace(/\b[1-4]\s*(?:gio|tieng)\b/g, " ")
    .replace(
      /\b(tim|kiem|goi y|de xuat|chon|dat|giu cho|book|bao gia|tinh tien|het bao nhieu|gia bao nhieu|gia re|re nhat|tiet kiem|cho toi|giup toi|dum toi|voi|va|co|khong|nao|trong|con trong|gio cao diem|cao diem|hom nay|ngay mai|ngay mot|ngay kia|mai|sang|trua|chieu|toi|dem|nay|thu [2-7]|chu nhat|cn|luc|tu|vao|den|tham pvc|san go|tieu chuan|pvc|tham|go|san cau long|cau long|cum san|cum|san|o|tai|khu vuc|quan|phuong|muon|can|loai|mat|duoc|khong|a|nha|nhe|gi|them|thue)\b/g,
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
      surfaceType: null,
      maxPrice: null,
      sortByPrice: false,
      racketCount: 0,
      shuttlecockTubes: 0,
      keyword: "",
    };
  }

  let { date, dateExplicit } = extractDate(normText, nowMs);
  const timeInfo = extractTimeRange(normText);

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
    Boolean(surfaceType) ||
    Boolean(maxPrice) ||
    sortByPrice ||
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
    surfaceType,
    maxPrice,
    sortByPrice,
    racketCount,
    shuttlecockTubes,
    keyword,
  };
};

module.exports = {
  normalizeVietnamese,
  parseVietnameseBookingIntent,
};
