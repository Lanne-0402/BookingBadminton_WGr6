// TODO (TV2): Implement Court CRUD, lọc/tìm kiếm/phân trang, upload ảnh Cloudinary, ràng buộc xóa 409
// Nhánh gợi ý: feature/tv2-court-api

const notImplemented = (name) => (req, res) =>
  res.status(501).json({
    success: false,
    message: `Endpoint ${name} chưa được hiện thực (TV2 đang phát triển)`,
  });

module.exports = {
  getCourts: notImplemented("GET /api/courts"),
  getCourtBySlug: notImplemented("GET /api/courts/:slug"),
  createCourt: notImplemented("POST /api/courts"),
  updateCourt: notImplemented("PUT /api/courts/:id"),
  uploadCourtImages: notImplemented("POST /api/courts/:id/images"),
  deleteCourt: notImplemented("DELETE /api/courts/:id"),
};
