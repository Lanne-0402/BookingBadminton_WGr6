const mongoose = require("mongoose");

const FacilitySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Tên cơ sở không được để trống"],
      unique: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    district: {
      type: String,
      required: [true, "Quận/Huyện không được để trống"],
      trim: true,
    },
    address: {
      type: String,
      required: [true, "Địa chỉ không được để trống"],
      trim: true,
    },
    description: {
      type: String,
      default: "",
    },
    openTime: {
      type: String,
      required: true,
      default: "05:00",
      match: [/^\d{2}:00$/, "Giờ mở cửa phải theo định dạng HH:00"],
    },
    closeTime: {
      type: String,
      required: true,
      default: "23:00",
      match: [/^\d{2}:00$/, "Giờ đóng cửa phải theo định dạng HH:00"],
    },
    amenities: {
      type: [String],
      default: [],
    },
    coverImage: {
      type: String,
      default: "",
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

FacilitySchema.index({ district: 1, isActive: 1 });

module.exports = mongoose.model("Facility", FacilitySchema);
