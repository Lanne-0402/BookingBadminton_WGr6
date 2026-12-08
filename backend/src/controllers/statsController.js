// @ts-check
const { statsService } = require("../services/statsService");

/**
 * @param {any} _req
 * @param {any} res
 * @param {any} next
 */
const getOverviewStats = async (_req, res, next) => {
  try {
    const data = await statsService.getOverviewStats();
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getOverviewStats,
};
