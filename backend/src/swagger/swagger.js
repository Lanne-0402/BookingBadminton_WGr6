const swaggerJsdoc = require("swagger-jsdoc");

const servers = [
  {
    url: `http://localhost:${process.env.PORT || 5000}`,
    description: "Local Development Server",
  },
];

if (process.env.BACKEND_URL) {
  servers.push({
    url: process.env.BACKEND_URL,
    description: "Production Server",
  });
}

const options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "Badminton Court Booking API — Nhóm 6",
      version: "1.0.0",
      description:
        "Tài liệu RESTful API cho đồ án cuối kỳ môn Lập trình Web: Nền tảng đặt lịch sân cầu lông.",
    },
    servers,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
      schemas: {
        User: {
          type: "object",
          properties: {
            _id: { type: "string", example: "6755a1b2c3d4e5f6a7b8c9d0" },
            name: { type: "string", example: "Nông Thị Hồng Lan" },
            email: { type: "string", format: "email", example: "lan@ptit.edu.vn" },
            phone: { type: "string", example: "0912345678" },
            avatar: { type: "string", example: "" },
            role: { type: "string", enum: ["USER", "ADMIN"], example: "USER" },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        AuthTokens: {
          type: "object",
          properties: {
            success: { type: "boolean", example: true },
            message: { type: "string", example: "Làm mới phiên đăng nhập thành công" },
            data: {
              type: "object",
              properties: {
                accessToken: { type: "string", example: "eyJhbGciOiJIUzI1NiIs..." },
                refreshToken: { type: "string", example: "eyJhbGciOiJIUzI1NiIs..." },
              },
            },
          },
        },
        AuthResponse: {
          type: "object",
          properties: {
            success: { type: "boolean", example: true },
            message: { type: "string", example: "Đăng nhập thành công" },
            data: {
              type: "object",
              properties: {
                user: { $ref: "#/components/schemas/User" },
                accessToken: { type: "string", example: "eyJhbGciOiJIUzI1NiIs..." },
                refreshToken: { type: "string", example: "eyJhbGciOiJIUzI1NiIs..." },
              },
            },
          },
        },
        ErrorResponse: {
          type: "object",
          properties: {
            success: { type: "boolean", example: false },
            message: { type: "string", example: "Mô tả lỗi" },
          },
        },
        ValidationErrorResponse: {
          type: "object",
          properties: {
            success: { type: "boolean", example: false },
            message: { type: "string", example: "Dữ liệu không hợp lệ" },
            errors: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  field: { type: "string", example: "phone" },
                  message: { type: "string", example: "Số điện thoại Việt Nam không hợp lệ" },
                },
              },
            },
          },
        },
      },
    },
  },
  apis: ["./src/routes/*.js", "./src/swagger/catalogWrites.yaml"],
};

module.exports = swaggerJsdoc(options);
