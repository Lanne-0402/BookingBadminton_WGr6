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
      match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug chỉ gồm chữ, số và dấu gạch nối"],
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
      match: [/^(?:[01]\d|2[0-3]):00$/, "Giờ mở cửa phải nằm trong khoảng 00:00–23:00"],
    },
    closeTime: {
      type: String,
      required: true,
      default: "23:00",
      match: [/^(?:[01]\d|2[0-4]):00$/, "Giờ đóng cửa phải nằm trong khoảng 00:00–24:00"],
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

FacilitySchema.pre("validate", function () {
  const isChangingHours = this.isNew || this.isModified("openTime") || this.isModified("closeTime");
  if (isChangingHours && this.openTime && this.closeTime && this.closeTime <= this.openTime) {
    this.invalidate("closeTime", "Giờ đóng cửa phải sau giờ mở cửa");
  }
});

module.exports = mongoose.model("Facility", FacilitySchema);
