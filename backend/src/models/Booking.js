// @ts-check
const mongoose = require("mongoose");
const Counter = require("./Counter");
const { expandSlots, parseHour } = require("../utils/priceHelper");
const { ACTIVE_SLOT_STATUSES } = require("../utils/bookingStateMachine");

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
    slots: {
      type: [String],
      required: true,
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
    paymentStatus: {
      type: String,
      enum: ["UNPAID", "PAID", "REFUNDED"],
      default: "UNPAID",
    },
    paymentMethod: {
      type: String,
      enum: ["VIETQR", "CASH"],
      default: "VIETQR",
    },
    paidAt: {
      type: Date,
      default: null,
    },
    paymentRef: {
      type: String,
      default: "",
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
    expiresAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

BookingSchema.pre("validate", function () {
  if (this.startTime && this.endTime && parseHour(this.endTime) > parseHour(this.startTime)) {
    this.slots = expandSlots(this.startTime, this.endTime);
  }
});

BookingSchema.pre("save", async function () {
  if (!this.bookingCode) {
    const dateKey = this.date.replace(/-/g, "");
    const session = typeof this.$session === "function" ? this.$session() : null;
    const counter = await Counter.findByIdAndUpdate(
      dateKey,
      { $inc: { seq: 1 } },
      { upsert: true, new: true, ...(session ? { session } : {}) }
    );
    const seq = counter ? counter.seq : 1;
    this.bookingCode = `BDM-${dateKey}-${String(seq).padStart(4, "0")}`;
  }
});

BookingSchema.index({ courtId: 1, date: 1, status: 1 });
BookingSchema.index({ userId: 1, createdAt: -1 });
BookingSchema.index({ status: 1, date: -1 });
BookingSchema.index({ status: 1, paymentStatus: 1, expiresAt: 1 });
BookingSchema.index(
  { courtId: 1, date: 1, slots: 1 },
  {
    unique: true,
    name: "uniq_active_court_date_slot",
    partialFilterExpression: { status: { $in: [...ACTIVE_SLOT_STATUSES] } },
  }
);

module.exports = mongoose.model("Booking", BookingSchema);
