require("dotenv").config();
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const User = require("./models/User");
const Facility = require("./models/Facility");
const Court = require("./models/Court");
const Booking = require("./models/Booking");
const { calculateBookingQuote } = require("./utils/priceHelper");
const { getVietnamTime } = require("./utils/vietnamTime");

const seed = async () => {
  try {
    await connectDB();
    console.log("Đang xóa dữ liệu cũ...");
    await Promise.all([
      Booking.deleteMany({}),
      Court.deleteMany({}),
      Facility.deleteMany({}),
      User.deleteMany({}),
    ]);

    // 1. Tạo tài khoản mẫu (Admin & User)
    const adminPassword = await bcrypt.hash("Admin@123", 10);
    const userPassword = await bcrypt.hash("User@123", 10);

    const [admin, user1, user2] = await User.create([
      {
        name: "Quản trị viên Sân Cầu Lông",
        email: "admin@badminton.vn",
        password: adminPassword,
        phone: "0901000001",
        role: "ADMIN",
      },
      {
        name: "Nguyễn Văn An",
        email: "an.nguyen@ptit.edu.vn",
        password: userPassword,
        phone: "0912345678",
        role: "USER",
      },
      {
        name: "Trần Thị Bình",
        email: "binh.tran@ptit.edu.vn",
        password: userPassword,
        phone: "0987654321",
        role: "USER",
      },
    ]);

    // 2. Tạo 4 Cơ sở / Cụm sân mẫu
    const facilities = await Facility.create([
      {
        name: "Cụm Sân Cầu Lông Thủ Đức Arena",
        slug: "cum-san-cau-long-thu-duc-arena",
        district: "TP. Thủ Đức",
        address: "97 Man Thiện, Phường Hiệp Phú, TP. Thủ Đức, TP.HCM",
        description: "Cụm sân thảm PVC chuẩn thi đấu, trần cao 11m, ánh sáng chống chói gần PTIT.",
        openTime: "05:00",
        closeTime: "23:00",
        amenities: ["Giữ xe miễn phí", "Căn tin", "Cho thuê vợt", "Phòng tắm", "Wifi"],
        coverImage: "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?w=1200",
      },
      {
        name: "CLB Cầu Lông Bình Thạnh Pro",
        slug: "clb-cau-long-binh-thanh-pro",
        district: "Quận Bình Thạnh",
        address: "184 Điện Biên Phủ, Phường 17, Quận Bình Thạnh, TP.HCM",
        description: "Không gian rộng thoáng, có khu vực ngồi chờ máy lạnh và bán đầy đủ phụ kiện cầu lông.",
        openTime: "05:00",
        closeTime: "22:00",
        amenities: ["Giữ xe miễn phí", "Căn tin", "Cho thuê vợt", "Wifi"],
        coverImage: "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?w=1200",
      },
      {
        name: "Sân Cầu Lông Quận 9 Smash",
        slug: "san-cau-long-quan-9-smash",
        district: "TP. Thủ Đức",
        address: "256 Lê Văn Việt, Phường Tăng Nhơn Phú B, TP. Thủ Đức, TP.HCM",
        description: "Mặt sân mới nâng cấp, giá sinh viên, thuận tiện giao thông khu vực Quận 9 cũ.",
        openTime: "06:00",
        closeTime: "23:00",
        amenities: ["Giữ xe miễn phí", "Cho thuê vợt", "Nước uống miễn phí"],
        coverImage: "https://images.unsplash.com/photo-1599474924187-334a4ae5bd3c?w=1200",
      },
      {
        name: "Trung Tâm Cầu Lông Quận 7 Victory",
        slug: "trung-tam-cau-long-quan-7-victory",
        district: "Quận 7",
        address: "42 Nguyễn Thị Thập, Phường Tân Hưng, Quận 7, TP.HCM",
        description: "Sân gỗ cao cấp kết hợp thảm thi đấu BWF, phù hợp đánh giải và luyện tập chuyên sâu.",
        openTime: "05:00",
        closeTime: "23:00",
        amenities: ["Giữ xe miễn phí", "Căn tin", "Cho thuê vợt", "Phòng tắm", "Wifi", "Bãi ô tô"],
        coverImage: "https://images.unsplash.com/photo-1521537634581-0dced2fee2ef?w=1200",
      },
    ]);

    // 3. Tạo 16 sân cầu lông trải đều 4 cơ sở
    const facilitiesById = new Map(facilities.map((facility) => [String(facility._id), facility]));
    const courtsData = [
      // Thủ Đức Arena
      { name: "Sân 01 - Thảm PVC Chuẩn", slug: "thu-duc-san-01-tham-pvc", facilityId: facilities[0]._id, surfaceType: "THAM_PVC", pricePerHour: 80000, peakPricePerHour: 120000, status: "ACTIVE" },
      { name: "Sân 02 - Thảm PVC Chuẩn", slug: "thu-duc-san-02-tham-pvc", facilityId: facilities[0]._id, surfaceType: "THAM_PVC", pricePerHour: 80000, peakPricePerHour: 120000, status: "ACTIVE" },
      { name: "Sân 03 - VIP Góc Thoáng", slug: "thu-duc-san-03-vip", facilityId: facilities[0]._id, surfaceType: "THAM_PVC", pricePerHour: 95000, peakPricePerHour: 140000, status: "ACTIVE" },
      { name: "Sân 04 - Tiêu Chuẩn", slug: "thu-duc-san-04-tieu-chuan", facilityId: facilities[0]._id, surfaceType: "TIEU_CHUAN", pricePerHour: 70000, peakPricePerHour: 105000, status: "ACTIVE" },
      // Bình Thạnh Pro
      { name: "Sân A1 - Thảm Yonex", slug: "binh-thanh-san-a1", facilityId: facilities[1]._id, surfaceType: "THAM_PVC", pricePerHour: 90000, peakPricePerHour: 130000, status: "ACTIVE" },
      { name: "Sân A2 - Thảm Yonex", slug: "binh-thanh-san-a2", facilityId: facilities[1]._id, surfaceType: "THAM_PVC", pricePerHour: 90000, peakPricePerHour: 130000, status: "ACTIVE" },
      { name: "Sân A3 - Sân Gỗ", slug: "binh-thanh-san-a3-go", facilityId: facilities[1]._id, surfaceType: "SAN_GO", pricePerHour: 100000, peakPricePerHour: 145000, status: "MAINTENANCE" },
      { name: "Sân A4 - Thảm PVC", slug: "binh-thanh-san-a4-pvc", facilityId: facilities[1]._id, surfaceType: "THAM_PVC", pricePerHour: 85000, peakPricePerHour: 125000, status: "ACTIVE" },
      // Quận 9 Smash
      { name: "Sân S1 - Tiêu Chuẩn", slug: "q9-smash-san-s1", facilityId: facilities[2]._id, surfaceType: "TIEU_CHUAN", pricePerHour: 65000, peakPricePerHour: 95000, status: "ACTIVE" },
      { name: "Sân S2 - Tiêu Chuẩn", slug: "q9-smash-san-s2", facilityId: facilities[2]._id, surfaceType: "TIEU_CHUAN", pricePerHour: 65000, peakPricePerHour: 95000, status: "ACTIVE" },
      { name: "Sân S3 - Thảm PVC", slug: "q9-smash-san-s3-pvc", facilityId: facilities[2]._id, surfaceType: "THAM_PVC", pricePerHour: 75000, peakPricePerHour: 110000, status: "ACTIVE" },
      { name: "Sân S4 - Sân Gỗ", slug: "q9-smash-san-s4-go", facilityId: facilities[2]._id, surfaceType: "SAN_GO", pricePerHour: 85000, peakPricePerHour: 125000, status: "ACTIVE" },
      // Quận 7 Victory
      { name: "Sân V1 - Sân Gỗ Cao Cấp", slug: "q7-victory-san-v1-go", facilityId: facilities[3]._id, surfaceType: "SAN_GO", pricePerHour: 110000, peakPricePerHour: 160000, status: "ACTIVE" },
      { name: "Sân V2 - Sân Gỗ Cao Cấp", slug: "q7-victory-san-v2-go", facilityId: facilities[3]._id, surfaceType: "SAN_GO", pricePerHour: 110000, peakPricePerHour: 160000, status: "ACTIVE" },
      { name: "Sân V3 - Thảm Thi Đấu", slug: "q7-victory-san-v3-pvc", facilityId: facilities[3]._id, surfaceType: "THAM_PVC", pricePerHour: 100000, peakPricePerHour: 150000, status: "ACTIVE" },
      { name: "Sân V4 - Tiêu Chuẩn", slug: "q7-victory-san-v4-tieu-chuan", facilityId: facilities[3]._id, surfaceType: "TIEU_CHUAN", pricePerHour: 85000, peakPricePerHour: 125000, status: "ACTIVE" },
    ].map((c) => ({
      ...c,
      description: `${c.name} được bảo dưỡng định kỳ, ánh sáng LED chuẩn thi đấu, mặt sân êm và chống trơn trượt.`,
      images: [facilitiesById.get(String(c.facilityId)).coverImage],
    }));

    const courts = await Court.create(courtsData);
    const courtsBySlug = new Map(courts.map((court) => [court.slug, court]));

    // 4. Tạo một vài đơn đặt sân mẫu đủ 4 trạng thái
    const { date: today } = getVietnamTime();
    const formatDate = (offsetDays) => {
      const d = new Date(today + "T00:00:00Z");
      d.setUTCDate(d.getUTCDate() + offsetDays);
      return d.toISOString().slice(0, 10);
    };

    const sampleBookings = [
      { user: user1, courtSlug: "thu-duc-san-01-tham-pvc", date: formatDate(-2), startTime: "18:00", endTime: "20:00", racketCount: 2, shuttlecockTubes: 1, status: "COMPLETED" },
      { user: user2, courtSlug: "binh-thanh-san-a1", date: formatDate(-1), startTime: "07:00", endTime: "09:00", racketCount: 0, shuttlecockTubes: 1, status: "COMPLETED" },
      { user: user1, courtSlug: "thu-duc-san-01-tham-pvc", date: formatDate(1), startTime: "17:00", endTime: "19:00", racketCount: 1, shuttlecockTubes: 0, status: "CONFIRMED" },
      { user: user2, courtSlug: "q9-smash-san-s1", date: formatDate(1), startTime: "19:00", endTime: "21:00", racketCount: 2, shuttlecockTubes: 1, status: "PENDING" },
      { user: user1, courtSlug: "q7-victory-san-v1-go", date: formatDate(2), startTime: "08:00", endTime: "09:00", racketCount: 0, shuttlecockTubes: 0, status: "CANCELLED" },
    ];

    for (const item of sampleBookings) {
      const court = courtsBySlug.get(item.courtSlug);
      const quote = calculateBookingQuote({
        pricePerHour: court.pricePerHour,
        peakPricePerHour: court.peakPricePerHour,
        startTime: item.startTime,
        endTime: item.endTime,
        racketCount: item.racketCount,
        shuttlecockTubes: item.shuttlecockTubes,
      });

      await Booking.create({
        userId: item.user._id,
        courtId: court._id,
        facilityId: court.facilityId,
        customerName: item.user.name,
        customerPhone: item.user.phone,
        date: item.date,
        startTime: item.startTime,
        endTime: item.endTime,
        durationHours: quote.durationHours,
        extras: {
          racketCount: item.racketCount,
          shuttlecockTubes: item.shuttlecockTubes,
          extrasTotal: quote.extrasTotal,
        },
        courtPrice: quote.courtPrice,
        discountAmount: quote.discountAmount,
        totalPrice: quote.totalPrice,
        status: item.status,
        note: "Dữ liệu mẫu khởi tạo",
      });
    }

    console.log("Seed thành công!");
    console.log("  - Admin demo: admin@badminton.vn / Admin@123");
    console.log("  - User demo : an.nguyen@ptit.edu.vn / User@123");
    console.log(`  - Facilities: ${facilities.length}, Courts: ${courts.length}, Bookings: ${sampleBookings.length}`);
  } catch (error) {
    console.error("Seed lỗi:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

seed();
