const mongoose = require("mongoose");

const CourtSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Tên sân không được để trống"],
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug chỉ gồm chữ, số và dấu gạch nối"],
    },
    facilityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Facility",
      required: [true, "Sân phải thuộc một cơ sở"],
    },
    surfaceType: {
      type: String,
      enum: ["THAM_PVC", "SAN_GO", "TIEU_CHUAN"],
      default: "THAM_PVC",
    },
    pricePerHour: {
      type: Number,
      required: [true, "Giá giờ thường không được để trống"],
      min: [10000, "Giá thuê tối thiểu 10.000đ/giờ"],
    },
    peakPricePerHour: {
      type: Number,
      required: [true, "Giá giờ cao điểm không được để trống"],
      min: [10000, "Giá giờ cao điểm tối thiểu 10.000đ/giờ"],
    },
    description: {
      type: String,
      default: "",
    },
    images: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ["ACTIVE", "MAINTENANCE"],
      default: "ACTIVE",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

CourtSchema.index({ facilityId: 1, status: 1, isActive: 1 });
CourtSchema.index({ pricePerHour: 1 });
CourtSchema.index({ surfaceType: 1 });

module.exports = mongoose.model("Court", CourtSchema);
