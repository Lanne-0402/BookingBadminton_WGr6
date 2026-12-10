// @ts-check
const Booking = require("../models/Booking");
const Court = require("../models/Court");
const Facility = require("../models/Facility");
const { parseHour } = require("../utils/priceHelper");
const { getTodayDateVN, getLastNDaysVN } = require("../utils/timeHelper");
const {
  BOOKING_STATUSES,
  ACTIVE_SLOT_STATUSES,
  REVENUE_STATUSES,
} = require("../utils/bookingStateMachine");

/**
 * @param {{ nowFn?: () => number }} [options]
 */
const createStatsService = (options = {}) => {
  const getNow = options.nowFn || (() => Date.now());

  const getOverviewStats = async () => {
    const nowMs = getNow();
    const today = getTodayDateVN(nowMs);
    const last7Dates = getLastNDaysVN(7, nowMs);
    const oldest7Date = last7Dates[0];

    // Load active facilities & active courts to compute today's denominator & active court IDs
    const activeFacilities = await Facility.find({ isActive: true })
      .select("_id openTime closeTime")
      .lean();
    const facilityHoursMap = new Map(
      activeFacilities.map((f) => [
        f._id.toString(),
        Math.max(0, parseHour(f.closeTime) - parseHour(f.openTime)),
      ])
    );
    const activeFacilityIds = activeFacilities.map((f) => f._id);

    const activeCourts =
      activeFacilityIds.length > 0
        ? await Court.find({
            facilityId: { $in: activeFacilityIds },
            status: "ACTIVE",
            isActive: true,
          })
            .select("_id facilityId")
            .lean()
        : [];

    let totalAvailableHours = 0;
    const activeCourtIds = [];
    for (const c of activeCourts) {
      activeCourtIds.push(c._id);
      totalAvailableHours += facilityHoursMap.get(c.facilityId.toString()) || 0;
    }

    const [facetResult] = await Booking.aggregate([
      {
        $facet: {
          byStatus: [
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ],
          totalRevenue: [
            { $match: { status: { $in: [...REVENUE_STATUSES] } } },
            { $group: { _id: null, revenue: { $sum: "$totalPrice" } } },
          ],
          paymentBreakdown: [
            {
              $group: {
                _id: { $ifNull: ["$paymentStatus", "UNPAID"] },
                amount: { $sum: "$totalPrice" },
                count: { $sum: 1 },
              },
            },
          ],
          todayBooked: [
            {
              $match: {
                date: today,
                status: { $in: [...ACTIVE_SLOT_STATUSES] },
                courtId: { $in: activeCourtIds },
              },
            },
            { $group: { _id: null, bookedHours: { $sum: "$durationHours" } } },
          ],
          last7Days: [
            {
              $match: {
                status: { $in: [...REVENUE_STATUSES] },
                date: { $gte: oldest7Date, $lte: today },
              },
            },
            {
              $group: {
                _id: "$date",
                revenue: { $sum: "$totalPrice" },
                bookingCount: { $sum: 1 },
              },
            },
          ],
          topCourts: [
            { $match: { status: { $in: [...REVENUE_STATUSES] } } },
            {
              $group: {
                _id: "$courtId",
                revenue: { $sum: "$totalPrice" },
                bookingCount: { $sum: 1 },
              },
            },
            { $sort: { revenue: -1, bookingCount: -1 } },
            { $limit: 5 },
            {
              $lookup: {
                from: "courts",
                localField: "_id",
                foreignField: "_id",
                as: "court",
              },
            },
            { $unwind: { path: "$court", preserveNullAndEmptyArrays: true } },
            {
              $lookup: {
                from: "facilities",
                localField: "court.facilityId",
                foreignField: "_id",
                as: "facility",
              },
            },
            { $unwind: { path: "$facility", preserveNullAndEmptyArrays: true } },
            {
              $project: {
                _id: 0,
                courtId: { $toString: "$_id" },
                courtName: { $ifNull: ["$court.name", "Sân đã xóa"] },
                facilityName: { $ifNull: ["$facility.name", ""] },
                revenue: 1,
                bookingCount: 1,
              },
            },
          ],
        },
      },
    ]);

    /** @type {Record<string, number>} */
    const bookingsByStatus = {};
    for (const s of BOOKING_STATUSES) {
      bookingsByStatus[s] = 0;
    }
    let totalBookings = 0;
    for (const row of facetResult?.byStatus || []) {
      if (row._id in bookingsByStatus) {
        bookingsByStatus[row._id] = row.count;
      }
      totalBookings += row.count;
    }

    const totalRevenue = facetResult?.totalRevenue?.[0]?.revenue || 0;
    const bookedHours = facetResult?.todayBooked?.[0]?.bookedHours || 0;
    const occupancyRate =
      totalAvailableHours > 0
        ? Math.round((bookedHours / totalAvailableHours) * 10000) / 100
        : 0;

    /** @type {Map<string, { revenue: number, bookingCount: number }>} */
    const last7Map = new Map();
    for (const row of facetResult?.last7Days || []) {
      last7Map.set(row._id, {
        revenue: row.revenue,
        bookingCount: row.bookingCount,
      });
    }
    const revenueLast7Days = last7Dates.map((date) => {
      const entry = last7Map.get(date);
      return {
        date,
        revenue: entry ? entry.revenue : 0,
        bookingCount: entry ? entry.bookingCount : 0,
      };
    });

    const paymentSummary = {
      paidRevenue: 0,
      unpaidRevenue: 0,
      refundedAmount: 0,
      paidCount: 0,
      unpaidCount: 0,
      refundedCount: 0,
    };
    for (const row of facetResult?.paymentBreakdown || []) {
      if (row._id === "PAID") {
        paymentSummary.paidRevenue = row.amount;
        paymentSummary.paidCount = row.count;
      } else if (row._id === "REFUNDED") {
        paymentSummary.refundedAmount = row.amount;
        paymentSummary.refundedCount = row.count;
      } else {
        paymentSummary.unpaidRevenue += row.amount;
        paymentSummary.unpaidCount += row.count;
      }
    }

    return {
      totalRevenue,
      totalBookings,
      bookingsByStatus,
      paymentSummary,
      today: {
        date: today,
        bookedHours,
        totalAvailableHours,
        occupancyRate,
      },
      topCourts: facetResult?.topCourts || [],
      revenueLast7Days,
    };
  };

  return { getOverviewStats };
};

const statsService = createStatsService();

module.exports = {
  createStatsService,
  statsService,
};
