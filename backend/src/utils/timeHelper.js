// @ts-check

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_BOOKING_HOURS = 4;
const MAX_ADVANCE_DAYS = 30;
const CANCEL_CUTOFF_MS = 2 * 60 * 60 * 1000;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const HOUR_RE = /^(\d{2}):00$/;

/**
 * Check whether dateStr is a real calendar date in YYYY-MM-DD format
 * (rejects rollover dates like "2026-02-30" or "2026-13-01").
 * @param {string} dateStr
 * @returns {boolean}
 */
const isValidCalendarDate = (dateStr) => {
  const match = DATE_RE.exec(dateStr);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
};

/**
 * Check whether timeStr is a whole hour in HH:00 format ("00:00".."23:00", or "24:00" when allow24=true).
 * @param {string} timeStr
 * @param {{ allow24?: boolean }} [options]
 * @returns {boolean}
 */
const isValidHourTime = (timeStr, options = {}) => {
  const match = HOUR_RE.exec(timeStr);
  if (!match) return false;
  const hour = Number(match[1]);
  const maxHour = options.allow24 ? 24 : 23;
  return hour <= maxHour;
};

/**
 * Parse a VN local slot date + time into UTC epoch milliseconds (+07:00).
 * @param {string} dateStr
 * @param {string} timeStr
 * @returns {number}
 */
const parseSlotDateTime = (dateStr, timeStr) => Date.parse(`${dateStr}T${timeStr}:00+07:00`);

/**
 * Return today's date string ("YYYY-MM-DD") in UTC+7.
 * @param {number} [nowMs]
 * @returns {string}
 */
const getTodayDateVN = (nowMs = Date.now()) =>
  new Date(nowMs + VN_OFFSET_MS).toISOString().slice(0, 10);

/**
 * Shift a YYYY-MM-DD date string by `days` calendar days (can be negative).
 * @param {string} dateStr
 * @param {number} days
 * @returns {string}
 */
const addDaysVN = (dateStr, days) => {
  const baseMs = Date.parse(`${dateStr}T00:00:00Z`);
  return new Date(baseMs + days * DAY_MS).toISOString().slice(0, 10);
};

/**
 * Return `days` consecutive VN dates ending at today (oldest -> today).
 * @param {number} days
 * @param {number} [nowMs]
 * @returns {string[]}
 */
const getLastNDaysVN = (days, nowMs = Date.now()) => {
  const today = getTodayDateVN(nowMs);
  /** @type {string[]} */
  const result = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    result.push(addDaysVN(today, -offset));
  }
  return result;
};

/**
 * Return true if the slot start time (UTC+7) is at or before `nowMs`.
 * @param {string} dateStr
 * @param {string} startTime
 * @param {number} [nowMs]
 * @returns {boolean}
 */
const isPastSlot = (dateStr, startTime, nowMs = Date.now()) =>
  parseSlotDateTime(dateStr, startTime) <= nowMs;

/**
 * Return true iff `dateStr` is a valid calendar date within [todayVN, todayVN + 30 days].
 * @param {string} dateStr
 * @param {number} [nowMs]
 * @returns {boolean}
 */
const isWithinAdvanceWindow = (dateStr, nowMs = Date.now()) => {
  if (!isValidCalendarDate(dateStr)) return false;
  const today = getTodayDateVN(nowMs);
  const maxDate = addDaysVN(today, MAX_ADVANCE_DAYS);
  return dateStr >= today && dateStr <= maxDate;
};

/**
 * Return true iff remaining time until slot start (UTC+7) is >= 2 hours.
 * @param {string} dateStr
 * @param {string} startTime
 * @param {number} [nowMs]
 * @returns {boolean}
 */
const canCancelBooking = (dateStr, startTime, nowMs = Date.now()) =>
  parseSlotDateTime(dateStr, startTime) - nowMs >= CANCEL_CUTOFF_MS;

module.exports = {
  VN_OFFSET_MS,
  MAX_BOOKING_HOURS,
  MAX_ADVANCE_DAYS,
  CANCEL_CUTOFF_MS,
  isValidCalendarDate,
  isValidHourTime,
  parseSlotDateTime,
  getTodayDateVN,
  addDaysVN,
  getLastNDaysVN,
  isPastSlot,
  isWithinAdvanceWindow,
  canCancelBooking,
};
