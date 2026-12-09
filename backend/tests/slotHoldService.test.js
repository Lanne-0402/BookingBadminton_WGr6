// @ts-check
const { createSlotLockStore } = require("../src/services/slotLockStore");
const { createSlotHoldService, HOLD_TTL_MS } = require("../src/services/slotHoldService");

describe("slotLockStore & slotHoldService (Task 4)", () => {
  it("enforces deterministic 300s (5-minute) hold expiry using injectable clock", async () => {
    let now = 1_700_000_000_000;
    const nowFn = () => now;
    const store = createSlotLockStore({ nowFn });
    const service = createSlotHoldService({ store, nowFn, isEnabledFn: () => true });

    const holdA = await service.acquireUserHold({
      userId: "userA",
      courtId: "court1",
      date: "2026-12-20",
      startTime: "17:00",
      endTime: "19:00",
      slots: ["17:00", "18:00"],
    });

    expect(holdA.holdId).toBeTruthy();
    expect(holdA.ttlSeconds).toBe(300);
    expect(Date.parse(holdA.expiresAt)).toBe(now + HOLD_TTL_MS);

    // 1ms before expiry -> still blocks userB
    now += HOLD_TTL_MS - 1;
    await expect(
      service.acquireUserHold({
        userId: "userB",
        courtId: "court1",
        date: "2026-12-20",
        startTime: "18:00",
        endTime: "20:00",
        slots: ["18:00", "19:00"],
      })
    ).rejects.toMatchObject({ status: 409 });

    // Exactly at expiry -> auto-evicted, userB succeeds
    now += 1;
    const holdB = await service.acquireUserHold({
      userId: "userB",
      courtId: "court1",
      date: "2026-12-20",
      startTime: "18:00",
      endTime: "20:00",
      slots: ["18:00", "19:00"],
    });
    expect(holdB.userId).toBe("userB");
  });

  it("evicts user's previous hold across courts when acquiring a new hold and blocks wrong-user release (403)", async () => {
    let now = 1_700_000_000_000;
    const store = createSlotLockStore({ nowFn: () => now });
    const service = createSlotHoldService({ store, nowFn: () => now, isEnabledFn: () => true });

    const holdCourt1 = await service.acquireUserHold({
      userId: "userA",
      courtId: "court1",
      date: "2026-12-20",
      startTime: "17:00",
      endTime: "19:00",
      slots: ["17:00", "18:00"],
    });

    // Wrong user cannot release userA's hold
    await expect(service.releaseUserHold(holdCourt1.holdId, "userB")).rejects.toMatchObject({
      status: 403,
    });
    const stillHeld = await service.getSlotHoldMap("court1", "2026-12-20", ["17:00", "18:00"]);
    expect(stillHeld["17:00"]?.userId).toBe("userA");

    // userA acquires a new hold on court2 -> court1 hold is immediately released
    const holdCourt2 = await service.acquireUserHold({
      userId: "userA",
      courtId: "court2",
      date: "2026-12-20",
      startTime: "18:00",
      endTime: "20:00",
      slots: ["18:00", "19:00"],
    });
    expect(holdCourt2.courtId).toBe("court2");

    // Old holdId is gone (404)
    await expect(service.releaseUserHold(holdCourt1.holdId, "userA")).rejects.toMatchObject({
      status: 404,
    });

    // userB can now hold court1 immediately
    const holdB = await service.acquireUserHold({
      userId: "userB",
      courtId: "court1",
      date: "2026-12-20",
      startTime: "17:00",
      endTime: "19:00",
      slots: ["17:00", "18:00"],
    });
    expect(holdB.userId).toBe("userB");
  });

  it("protects short mutex release with token ownership and serializes concurrent callbacks", async () => {
    const store = createSlotLockStore();
    const service = createSlotHoldService({ store, isEnabledFn: () => true });

    const token = await store.acquireMutex("lock:court:c1:2026-12-20", 5000);
    expect(token).toBeTruthy();

    // Wrong token cannot release
    expect(await store.releaseMutex("lock:court:c1:2026-12-20", "wrong-token")).toBe(false);
    // Second acquire fails while held
    expect(await store.acquireMutex("lock:court:c1:2026-12-20", 5000)).toBeNull();
    // Correct token releases
    expect(await store.releaseMutex("lock:court:c1:2026-12-20", /** @type {string} */ (token))).toBe(true);

    /** @type {string[]} */
    const order = [];
    await Promise.all([
      service.withCourtDateLock("c1", "2026-12-20", async () => {
        order.push("start-1");
        await new Promise((r) => setTimeout(r, 30));
        order.push("end-1");
      }),
      service.withCourtDateLock("c1", "2026-12-20", async () => {
        order.push("start-2");
        order.push("end-2");
      }),
    ]);

    expect(order).toEqual(["start-1", "end-1", "start-2", "end-2"]);
  });

  it("validates holdId / other-user hold during booking and consumes own hold afterward", async () => {
    let now = 1_700_000_000_000;
    const store = createSlotLockStore({ nowFn: () => now });
    const service = createSlotHoldService({ store, nowFn: () => now, isEnabledFn: () => true });

    const holdA = await service.acquireUserHold({
      userId: "userA",
      courtId: "c1",
      date: "2026-12-20",
      startTime: "17:00",
      endTime: "19:00",
      slots: ["17:00", "18:00"],
    });

    // userB blocked even without holdId
    await expect(
      service.assertCanBookSlots({
        userId: "userB",
        courtId: "c1",
        date: "2026-12-20",
        startTime: "18:00",
        endTime: "19:00",
        slots: ["18:00"],
      })
    ).rejects.toMatchObject({ status: 409 });

    // userA mismatched time with holdId -> 409
    await expect(
      service.assertCanBookSlots({
        userId: "userA",
        courtId: "c1",
        date: "2026-12-20",
        startTime: "17:00",
        endTime: "20:00",
        slots: ["17:00", "18:00", "19:00"],
        holdId: holdA.holdId,
      })
    ).rejects.toMatchObject({ status: 409 });

    // userA matching holdId -> passes
    await expect(
      service.assertCanBookSlots({
        userId: "userA",
        courtId: "c1",
        date: "2026-12-20",
        startTime: "17:00",
        endTime: "19:00",
        slots: ["17:00", "18:00"],
        holdId: holdA.holdId,
      })
    ).resolves.toBeUndefined();

    // Consume hold -> slots cleared
    await service.consumeUserHoldAfterBooking({
      userId: "userA",
      courtId: "c1",
      date: "2026-12-20",
      slots: ["17:00", "18:00"],
      holdId: holdA.holdId,
    });
    const afterConsume = await service.getSlotHoldMap("c1", "2026-12-20", ["17:00", "18:00"]);
    expect(afterConsume).toEqual({});
  });

  it("fails open dynamically to in-memory fallback and emits fallback warning when Redis rejects mid-flight", async () => {
    /** @type {Array<{ operation: string, error: string }>} */
    const fallbacks = [];
    const failingRedis = {
      set: async () => {
        throw new Error("ECONNREFUSED");
      },
      eval: async () => {
        throw new Error("ECONNREFUSED");
      },
      get: async () => {
        throw new Error("ECONNREFUSED");
      },
      mget: async () => {
        throw new Error("ECONNREFUSED");
      },
    };

    const store = createSlotLockStore({
      redisClient: /** @type {any} */ (failingRedis),
      onFallback: (info) => fallbacks.push(info),
    });
    const service = createSlotHoldService({ store, isEnabledFn: () => true });

    const hold = await service.acquireUserHold({
      userId: "userA",
      courtId: "c1",
      date: "2026-12-20",
      startTime: "17:00",
      endTime: "18:00",
      slots: ["17:00"],
    });
    expect(hold.userId).toBe("userA");

    const map = await service.getSlotHoldMap("c1", "2026-12-20", ["17:00"]);
    expect(map["17:00"]?.holdId).toBe(hold.holdId);

    const lockedResult = await service.withCourtDateLock("c1", "2026-12-20", async () => "ok");
    expect(lockedResult).toBe("ok");
    expect(fallbacks.length).toBeGreaterThanOrEqual(3);
    expect(fallbacks[0].error).toContain("ECONNREFUSED");
  });

  it("returns 503 on hold endpoints and bypasses hold checks when SLOT_HOLD_ENABLED=false", async () => {
    const store = createSlotLockStore();
    const service = createSlotHoldService({ store, isEnabledFn: () => false });

    expect(service.isHoldEnabled()).toBe(false);
    await expect(
      service.acquireUserHold({
        userId: "userA",
        courtId: "c1",
        date: "2026-12-20",
        startTime: "17:00",
        endTime: "18:00",
        slots: ["17:00"],
      })
    ).rejects.toMatchObject({ status: 503 });

    await expect(service.releaseUserHold("any-id", "userA")).rejects.toMatchObject({
      status: 503,
    });
    expect(await service.getSlotHoldMap("c1", "2026-12-20", ["17:00"])).toEqual({});
    await expect(
      service.assertCanBookSlots({
        userId: "userA",
        courtId: "c1",
        date: "2026-12-20",
        startTime: "17:00",
        endTime: "18:00",
        slots: ["17:00"],
      })
    ).resolves.toBeUndefined();
  });
});
