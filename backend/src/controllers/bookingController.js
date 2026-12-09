// TODO (TV3): Implement Available Slots, Quote, Create Booking (chống trùng giờ 409), My Bookings, Cancel (< 2h -> 409), Admin Bookings
// Nhánh gợi ý: feature/tv3-booking-api

const notImplemented = (name) => (_req, res) =>
  res.status(501).json({
    success: false,
    message: `Endpoint ${name} chưa được hiện thực (TV3 đang phát triển)`,
  });

module.exports = {
  getAvailableSlots: notImplemented("GET /api/courts/:courtId/slots"),
  getBookingQuote: notImplemented("POST /api/bookings/quote"),
  createBooking: notImplemented("POST /api/bookings"),
  getMyBookings: notImplemented("GET /api/bookings/me"),
  getBookingById: notImplemented("GET /api/bookings/:id"),
  cancelBooking: notImplemented("PATCH /api/bookings/:id/cancel"),
  getAdminBookings: notImplemented("GET /api/admin/bookings"),
  updateBookingStatus: notImplemented("PATCH /api/admin/bookings/:id/status"),
};
