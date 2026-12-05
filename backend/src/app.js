const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const swaggerUi = require("swagger-ui-express");
const swaggerSpec = require("./swagger/swagger");
const errorHandler = require("./middlewares/errorHandler");

const authRoutes = require("./routes/authRoutes");
const facilityRoutes = require("./routes/facilityRoutes");
const courtRoutes = require("./routes/courtRoutes");
const { bookingRoutes, adminBookingRoutes } = require("./routes/bookingRoutes");
const statsRoutes = require("./routes/statsRoutes");

const app = express();

// Security & Logging Middlewares
app.use(helmet());
app.use(
  cors({
    origin: process.env.ALLOWED_ORIGINS
      ? process.env.ALLOWED_ORIGINS.split(",").map((s) => s.trim())
      : "http://localhost:3000",
    credentials: true,
  })
);
app.use(morgan("dev"));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Swagger Documentation
app.use(
  "/api-docs",
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    swaggerOptions: { persistAuthorization: true },
    customSiteTitle: "Badminton Booking API Docs",
  })
);
app.get("/api-docs.json", (req, res) => res.json(swaggerSpec));

// Health Check
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Badminton Booking API is running",
    uptime: Math.round(process.uptime()),
  });
});

// Feature Routes
app.use("/api/auth", authRoutes);
app.use("/api/facilities", facilityRoutes);
app.use("/api/courts", courtRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/admin/bookings", adminBookingRoutes);
app.use("/api/stats", statsRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Không tìm thấy đường dẫn ${req.method} ${req.originalUrl}`,
  });
});

// Global Error Handler (đặt cuối cùng)
app.use(errorHandler);

module.exports = app;
