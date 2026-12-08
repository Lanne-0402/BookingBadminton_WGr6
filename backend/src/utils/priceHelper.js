// @ts-check

const PEAK_START_HOUR = 17;
const PEAK_END_HOUR = 21; // Slot 17:00, 18:00, 19:00, 20:00 là giờ cao điểm
const RACKET_PRICE = 25000;
const SHUTTLECOCK_TUBE_PRICE = 220000;
const MULTI_HOUR_DISCOUNT_PERCENT = 10;

/**
 * @param {string} timeStr
 * @returns {number}
 */
const parseHour = (timeStr) => parseInt(timeStr.split(":")[0], 10);

/**
 * @param {number} hour
 * @returns {boolean}
 */
const isPeakHour = (hour) => hour >= PEAK_START_HOUR && hour < PEAK_END_HOUR;

/**
 * Expand a [startTime, endTime) range into 1-hour slot labels, e.g. ("17:00", "19:00") -> ["17:00", "18:00"].
 * Must throw if endHour <= startHour.
 * @param {string} startTime
 * @param {string} endTime
 * @returns {string[]}
 */
const expandSlots = (startTime, endTime) => {
  const startHour = parseHour(startTime);
  const endHour = parseHour(endTime);
  if (endHour <= startHour) {
    throw new Error("Giờ kết thúc phải lớn hơn giờ bắt đầu");
  }
  /** @type {string[]} */
  const slots = [];
  for (let h = startHour; h < endHour; h += 1) {
    slots.push(`${String(h).padStart(2, "0")}:00`);
  }
  return slots;
};

/**
 * Tính báo giá đặt sân ở Backend (không tin giá gửi từ Frontend)
 * @param {{
 *   pricePerHour: number,
 *   peakPricePerHour: number,
 *   startTime: string,
 *   endTime: string,
 *   racketCount?: number,
 *   shuttlecockTubes?: number
 * }} input
 */
const calculateBookingQuote = ({
  pricePerHour,
  peakPricePerHour,
  startTime,
  endTime,
  racketCount = 0,
  shuttlecockTubes = 0,
}) => {
  const startHour = parseHour(startTime);
  const endHour = parseHour(endTime);
  const durationHours = endHour - startHour;

  if (durationHours <= 0) {
    throw new Error("Giờ kết thúc phải lớn hơn giờ bắt đầu");
  }

  let normalHours = 0;
  let peakHours = 0;
  let courtPrice = 0;

  for (let h = startHour; h < endHour; h += 1) {
    if (isPeakHour(h)) {
      peakHours += 1;
      courtPrice += peakPricePerHour;
    } else {
      normalHours += 1;
      courtPrice += pricePerHour;
    }
  }

  const discountPercent = durationHours >= 2 ? MULTI_HOUR_DISCOUNT_PERCENT : 0;
  const discountAmount = Math.round((courtPrice * discountPercent) / 100);
  const extrasTotal = racketCount * RACKET_PRICE + shuttlecockTubes * SHUTTLECOCK_TUBE_PRICE;
  const totalPrice = courtPrice - discountAmount + extrasTotal;

  return {
    durationHours,
    breakdown: { normalHours, peakHours },
    courtPrice,
    discountPercent,
    discountAmount,
    extrasTotal,
    totalPrice,
  };
};

module.exports = {
  PEAK_START_HOUR,
  PEAK_END_HOUR,
  RACKET_PRICE,
  SHUTTLECOCK_TUBE_PRICE,
  parseHour,
  isPeakHour,
  expandSlots,
  calculateBookingQuote,
};
