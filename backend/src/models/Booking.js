const mongoose = require("mongoose");

const ExtrasSchema = new mongoose.Schema(
  {
    racketCount: { type: Number, default: 0, min: 0, max: 10 },
    shuttlecockTubes: { type: Number, default: 0, min: 0, max: 10 },
    extrasTotal: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const BookingSchema = new mongoose.Schema(
  {
    bookingCode: {
      type: String,
      unique: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    courtId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Court",
      required: true,
    },
    facilityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Facility",
      required: true,
    },
    customerName: {
      type: String,
      required: [true, "Tên người đặt không được để trống"],
      trim: true,
    },
    customerPhone: {
      type: String,
      required: [true, "Số điện thoại không được để trống"],
      trim: true,
    },
    date: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có định dạng YYYY-MM-DD"],
    },
    startTime: {
      type: String,
      required: true,
      match: [/^\d{2}:00$/, "Giờ bắt đầu phải có định dạng HH:00"],
    },
    endTime: {
      type: String,
      required: true,
      match: [/^\d{2}:00$/, "Giờ kết thúc phải có định dạng HH:00"],
    },
    durationHours: {
      type: Number,
      required: true,
      min: 1,
    },
    extras: {
      type: ExtrasSchema,
      default: () => ({}),
    },
    courtPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    discountAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"],
      default: "PENDING",
    },
    note: {
      type: String,
      default: "",
      maxlength: 300,
    },
    cancelReason: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

BookingSchema.pre("save", async function () {
  if (!this.bookingCode) {
    const dateKey = this.date.replace(/-/g, "");
    const count = await mongoose.model("Booking").countDocuments({ date: this.date });
    this.bookingCode = `BDM-${dateKey}-${String(count + 1).padStart(4, "0")}`;
  }
});

BookingSchema.index({ courtId: 1, date: 1, status: 1 });
BookingSchema.index({ userId: 1, createdAt: -1 });
BookingSchema.index({ status: 1, date: -1 });

module.exports = mongoose.model("Booking", BookingSchema);
