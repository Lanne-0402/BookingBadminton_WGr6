// @ts-check

/** @typedef {"PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED"} BookingStatus */

/** @type {readonly BookingStatus[]} */
const BOOKING_STATUSES = Object.freeze(["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"]);

/** @type {readonly BookingStatus[]} */
const ACTIVE_SLOT_STATUSES = Object.freeze(["PENDING", "CONFIRMED", "COMPLETED"]);

/** @type {readonly BookingStatus[]} */
const REVENUE_STATUSES = Object.freeze(["CONFIRMED", "COMPLETED"]);

/** @type {Readonly<Record<BookingStatus, readonly BookingStatus[]>>} */
const ALLOWED_TRANSITIONS = Object.freeze({
  PENDING: /** @type {readonly BookingStatus[]} */ (Object.freeze(["CONFIRMED", "CANCELLED"])),
  CONFIRMED: /** @type {readonly BookingStatus[]} */ (Object.freeze(["COMPLETED", "CANCELLED"])),
  COMPLETED: /** @type {readonly BookingStatus[]} */ (Object.freeze([])),
  CANCELLED: /** @type {readonly BookingStatus[]} */ (Object.freeze([])),
});

/**
 * @param {string} status
 * @returns {status is BookingStatus}
 */
const isBookingStatus = (status) =>
  Object.prototype.hasOwnProperty.call(ALLOWED_TRANSITIONS, status);

/**
 * Check whether transitioning from `fromStatus` to `toStatus` is permitted.
 * @param {string} fromStatus
 * @param {string} toStatus
 * @returns {boolean}
 */
const canTransition = (fromStatus, toStatus) => {
  if (!isBookingStatus(fromStatus) || !isBookingStatus(toStatus)) return false;
  return ALLOWED_TRANSITIONS[fromStatus].includes(toStatus);
};

/**
 * Return all source statuses allowed to transition into `toStatus`.
 * Used by atomic conditional `Booking.findOneAndUpdate({ _id, status: { $in: ... } })`.
 * @param {string} toStatus
 * @returns {BookingStatus[]}
 */
const validFromStatusesFor = (toStatus) => {
  if (!isBookingStatus(toStatus)) return [];
  return BOOKING_STATUSES.filter((from) => ALLOWED_TRANSITIONS[from].includes(toStatus));
};

/**
 * Return true if `status` is a terminal state ("COMPLETED" or "CANCELLED").
 * @param {string} status
 * @returns {boolean}
 */
const isTerminalStatus = (status) => {
  if (!isBookingStatus(status)) return false;
  return ALLOWED_TRANSITIONS[status].length === 0;
};

module.exports = {
  BOOKING_STATUSES,
  ACTIVE_SLOT_STATUSES,
  REVENUE_STATUSES,
  ALLOWED_TRANSITIONS,
  canTransition,
  validFromStatusesFor,
  isTerminalStatus,
};
