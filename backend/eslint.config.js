const js = require("@eslint/js");
const globals = require("globals");

const TV3_FILES = [
  "src/models/Booking.js",
  "src/models/Counter*.js",
  "src/config/redis*.js",
  "src/middlewares/optionalAuth*.js",
  "src/middlewares/idempotency*.js",
  "src/validators/**/*.js",
  "src/utils/**/*.js",
  "src/services/**/*.js",
  "src/controllers/bookingController.js",
  "src/controllers/statsController.js",
  "src/controllers/aiController.js",
  "src/routes/bookingRoutes.js",
  "src/routes/statsRoutes.js",
  "src/routes/aiRoutes.js",
  "tests/**/*.js",
];

module.exports = [
  {
    ignores: ["node_modules/**", ".stryker-tmp/**", "reports/**"],
  },
  {
    files: TV3_FILES,
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "commonjs",
      globals: {
        ...globals.node,
      },
    },
    rules: {
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["tests/**/*.js"],
    languageOptions: {
      globals: {
        describe: "readonly",
        it: "readonly",
        test: "readonly",
        expect: "readonly",
        beforeAll: "readonly",
        afterAll: "readonly",
        beforeEach: "readonly",
        afterEach: "readonly",
        vi: "readonly",
      },
    },
  },
  {
    files: [
      "src/controllers/bookingController.js",
      "src/controllers/statsController.js",
      "src/controllers/aiController.js",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: ["../models/*", "**/models/*"],
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.name='require'][arguments.0.value=/(\\.\\.\\/models\\/|\\/models\\/)/]",
          message: "TV3 controllers must not import Mongoose models directly; delegate through services/.",
        },
      ],
    },
  },
];
