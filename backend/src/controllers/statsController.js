// TODO (TV3): Implement Dashboard Overview Stats (doanh thu, tỷ lệ lấp đầy, top sân, 7 ngày gần nhất)
// Nhánh gợi ý: feature/tv3-stats-api

const notImplemented = (name) => (_req, res) =>
  res.status(501).json({
    success: false,
    message: `Endpoint ${name} chưa được hiện thực (TV3 đang phát triển)`,
  });

module.exports = {
  getOverviewStats: notImplemented("GET /api/stats/overview"),
};
