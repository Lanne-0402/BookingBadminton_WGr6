// @ts-check
const crypto = require("crypto");
const { getRedisClient } = require("../config/redis");
const { createSlotLockStore } = require("./slotLockStore");
const { logEvent } = require("../utils/logger");

const HOLD_TTL_MS = 5 * 60 * 1000;
const MUTEX_TTL_MS = 5000;
const MUTEX_MAX_ATTEMPTS = 20;
const MUTEX_RETRY_BASE_MS = 40;
const MUTEX_RETRY_JITTER_MS = 25;

/**
 * @param {number} status
 * @param {string} message
 */
const httpError = (status, message) => {
  const err = /** @type {Error & { status?: number }} */ (new Error(message));
  err.status = status;
  return err;
};

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * @param {{
 *   store?: ReturnType<typeof createSlotLockStore>,
 *   nowFn?: () => number,
 *   isEnabledFn?: () => boolean
 * }} [options]
 */
const createSlotHoldService = (options = {}) => {
  const store =
    options.store ||
    createSlotLockStore({
      redisClient: getRedisClient(),
      nowFn: options.nowFn,
    });
  const isHoldEnabled =
    options.isEnabledFn || (() => process.env.SLOT_HOLD_ENABLED !== "false");

  /**
   * Execute `fn` inside a short distributed/in-memory mutex scoped to `(courtId, date)`.
   * @template T
   * @param {string} courtId
   * @param {string} date
   * @param {() => Promise<T>} fn
   * @returns {Promise<T>}
   */
  const withCourtDateLock = async (courtId, date, fn) => {
    const key = `lock:court:${courtId}:${date}`;
    /** @type {string | null} */
    let token = null;

    for (let attempt = 0; attempt < MUTEX_MAX_ATTEMPTS; attempt += 1) {
      token = await store.acquireMutex(key, MUTEX_TTL_MS);
      if (token) break;
      await sleep(MUTEX_RETRY_BASE_MS + Math.floor(Math.random() * MUTEX_RETRY_JITTER_MS));
    }

    if (!token) {
      logEvent("warn", "mutex.timeout", { courtId, date });
      throw httpError(409, "Hệ thống đang xử lý đơn khác cho sân này, vui lòng thử lại");
    }

    try {
      return await fn();
    } finally {
      await store.releaseMutex(key, token);
    }
  };

  /**
   * Acquire, zero-gap resize, or replace a 5-minute hold for `userId` and return diff metadata.
   * @param {{
   *   userId: string,
   *   courtId: string,
   *   date: string,
   *   startTime: string,
   *   endTime: string,
   *   slots: string[]
   * }} params
   */
  const acquireUserHoldWithMeta = async (params) => {
    if (!isHoldEnabled()) {
      throw httpError(503, "Tính năng giữ chỗ tạm thời đang tắt");
    }

    const holdId = crypto.randomUUID();
    const res = await store.acquireHold({
      holdId,
      userId: params.userId,
      courtId: params.courtId,
      date: params.date,
      startTime: params.startTime,
      endTime: params.endTime,
      slots: params.slots,
      ttlMs: HOLD_TTL_MS,
    });

    if (!res.ok) {
      logEvent("info", "hold.conflict", {
        userId: params.userId,
        courtId: params.courtId,
        date: params.date,
        conflictSlots: res.conflictSlots,
      });
      throw httpError(409, "Khung giờ đang có người khác giữ chỗ");
    }

    if (res.action !== "noop") {
      logEvent("info", "hold.acquired", {
        holdId: res.hold.holdId,
        action: res.action,
        userId: params.userId,
        courtId: params.courtId,
        date: params.date,
        slots: params.slots,
        addedSlots: res.addedSlots,
        removedSlots: res.removedSlots,
      });
    }
    return {
      hold: res.hold,
      action: res.action,
      evictedHold: res.evictedHold,
      addedSlots: res.addedSlots,
      removedSlots: res.removedSlots,
    };
  };

  /**
   * Acquire a 5-minute hold for `userId` on `slots` (zero-gap resize on overlap; evicts disjoint prior hold).
   * @param {{
   *   userId: string,
   *   courtId: string,
   *   date: string,
   *   startTime: string,
   *   endTime: string,
   *   slots: string[]
   * }} params
   */
  const acquireUserHold = async (params) => (await acquireUserHoldWithMeta(params)).hold;

  /**
   * Release a hold owned by `userId` and return its metadata when available.
   * @param {string} holdId
   * @param {string} userId
   */
  const releaseUserHold = async (holdId, userId) => {
    if (!isHoldEnabled()) {
      throw httpError(503, "Tính năng giữ chỗ tạm thời đang tắt");
    }

    const { status, hold } = await store.releaseHoldById(holdId, userId);
    if (status === "NOT_FOUND") {
      throw httpError(404, "Không tìm thấy phiên giữ chỗ hoặc đã hết hạn");
    }
    if (status === "FORBIDDEN") {
      throw httpError(403, "Bạn không có quyền hủy phiên giữ chỗ này");
    }
    logEvent("info", "hold.released", { holdId, userId });
    return hold ?? null;
  };

  /**
   * Fetch current active hold map for `(courtId, date)` across `hours`.
   * @param {string} courtId
   * @param {string} date
   * @param {string[]} hours
   */
  const getSlotHoldMap = async (courtId, date, hours) => {
    if (!isHoldEnabled()) return {};
    return store.getSlotHoldsForCourtDate(courtId, date, hours);
  };

  /**
   * Verify before creating a booking that `holdId` (if provided) is valid/owned/matching
   * and that no target slot is held by a different user.
   * @param {{
   *   userId: string,
   *   courtId: string,
   *   date: string,
   *   startTime: string,
   *   endTime: string,
   *   slots: string[],
   *   holdId?: string
   * }} params
   */
  const assertCanBookSlots = async ({
    userId,
    courtId,
    date,
    startTime,
    endTime,
    slots,
    holdId,
  }) => {
    if (!isHoldEnabled()) return;

    if (holdId) {
      const hold = await store.getHoldById(holdId);
      const matches =
        hold &&
        hold.userId === userId &&
        hold.courtId === courtId &&
        hold.date === date &&
        hold.startTime === startTime &&
        hold.endTime === endTime;
      if (!matches) {
        throw httpError(409, "Phiên giữ chỗ đã hết hạn hoặc không khớp khung giờ");
      }
    }

    const activeMap = await store.getSlotHoldsForCourtDate(courtId, date, slots);
    for (const hour of slots) {
      const entry = activeMap[hour];
      if (entry && entry.userId !== userId) {
        throw httpError(409, "Khung giờ đang có người khác giữ chỗ");
      }
    }
  };

  /**
   * Release the booking user's active hold if it matches `holdId` or overlaps the booked slots.
   * @param {{
   *   userId: string,
   *   courtId: string,
   *   date: string,
   *   slots: string[],
   *   holdId?: string
   * }} params
   */
  const consumeUserHoldAfterBooking = async ({ userId, courtId, date, slots, holdId }) => {
    if (!isHoldEnabled()) return;

    if (holdId) {
      await store.releaseHoldById(holdId, userId);
      return;
    }

    const slotSet = new Set(slots);
    await store.releaseUserHoldIfMatches(
      userId,
      (hold) =>
        hold.courtId === courtId &&
        hold.date === date &&
        hold.slots.some((s) => slotSet.has(s))
    );
  };

  return {
    isHoldEnabled,
    withCourtDateLock,
    acquireUserHold,
    acquireUserHoldWithMeta,
    releaseUserHold,
    getSlotHoldMap,
    assertCanBookSlots,
    consumeUserHoldAfterBooking,
    clearMemory: store.clearMemory,
  };
};

const slotHoldService = createSlotHoldService();

module.exports = {
  HOLD_TTL_MS,
  MUTEX_TTL_MS,
  createSlotHoldService,
  slotHoldService,
};
