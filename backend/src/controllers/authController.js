// TODO (TV1): Implement Auth logic (JWT thuần với email + password)
// Nhánh gợi ý: feature/tv1-auth-api

const notImplemented = (name) => (req, res) =>
  res.status(501).json({
    success: false,
    message: `Endpoint ${name} chưa được hiện thực (TV1 đang phát triển)`,
  });

module.exports = {
  register: notImplemented("POST /api/auth/register"),
  login: notImplemented("POST /api/auth/login"),
  refresh: notImplemented("POST /api/auth/refresh"),
  logout: notImplemented("POST /api/auth/logout"),
  getMe: notImplemented("GET /api/auth/me"),
  updateMe: notImplemented("PUT /api/auth/me"),
};
