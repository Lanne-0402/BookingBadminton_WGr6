const swaggerJsdoc = require("swagger-jsdoc");

const options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "Badminton Court Booking API — Nhóm 6",
      version: "1.0.0",
      description:
        "Tài liệu RESTful API cho đồ án cuối kỳ môn Lập trình Web: Nền tảng đặt lịch sân cầu lông.",
    },
    servers: [
      {
        url: "http://localhost:5000",
        description: "Local Development Server",
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
      schemas: {
        ErrorResponse: {
          type: "object",
          properties: {
            success: { type: "boolean", example: false },
            message: { type: "string", example: "Mô tả lỗi" },
          },
        },
      },
    },
  },
  apis: ["./src/routes/*.js", "./src/swagger/catalogWrites.yaml"],
};

module.exports = swaggerJsdoc(options);
