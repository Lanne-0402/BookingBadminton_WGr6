// TODO (TV2): Implement Facility CRUD + ràng buộc xóa 409 khi còn sân
// Nhánh gợi ý: feature/tv2-facility-api

const notImplemented = (name) => (req, res) =>
  res.status(501).json({
    success: false,
    message: `Endpoint ${name} chưa được hiện thực (TV2 đang phát triển)`,
  });

module.exports = {
  getFacilities: notImplemented("GET /api/facilities"),
  getFacilityBySlug: notImplemented("GET /api/facilities/:slug"),
  createFacility: notImplemented("POST /api/facilities"),
  updateFacility: notImplemented("PUT /api/facilities/:id"),
  deleteFacility: notImplemented("DELETE /api/facilities/:id"),
};
