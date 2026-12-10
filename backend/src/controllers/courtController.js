const { Types } = require("mongoose");
const { matchedData } = require("express-validator");
const Court = require("../models/Court");
const Facility = require("../models/Facility");
const Booking = require("../models/Booking");
const { literalSearch } = require("../utils/search");
const { catalogError, slugFromName } = require("../utils/catalog");
const { getVietnamTime } = require("../utils/vietnamTime");
const { uploadCourtImageBatch, removeCourtImages } = require("../config/cloudinary");

const getCourts = async (req, res, next) => {
  try {
    const {
      q, facility, facilityId = facility, district, surfaceType, minPrice, maxPrice, amenities,
      sortBy = "name", order = "asc", page = 1, limit = 9,
    } = matchedData(req, { locations: ["query"] });

    const includeInactive = res.locals.includeInactive;
    const courtFilters = includeInactive ? {} : { isActive: true };
    if (q) courtFilters.name = literalSearch(q);
    if (facilityId) courtFilters.facilityId = new Types.ObjectId(facilityId);
    if (surfaceType) courtFilters.surfaceType = surfaceType;
    if (minPrice !== undefined || maxPrice !== undefined) {
      courtFilters.pricePerHour = {};
      if (minPrice !== undefined) courtFilters.pricePerHour.$gte = minPrice;
      if (maxPrice !== undefined) courtFilters.pricePerHour.$lte = maxPrice;
    }

    const facilityFilters = includeInactive ? {} : { "facilityId.isActive": true };
    if (district) facilityFilters["facilityId.district"] = district;
    if (amenities) facilityFilters["facilityId.amenities"] = { $all: amenities };

    const sortField = sortBy === "price" ? "pricePerHour" : "name";
    const sort = { [sortField]: order === "desc" ? -1 : 1, _id: 1 };
    const [{ data, counts }] = await Court.aggregate([
      { $match: courtFilters },
      {
        $lookup: {
          from: Facility.collection.name,
          localField: "facilityId",
          foreignField: "_id",
          as: "facilityId",
        },
      },
      { $unwind: "$facilityId" },
      { $match: facilityFilters },
      {
        $facet: {
          data: [{ $sort: sort }, { $skip: (page - 1) * limit }, { $limit: limit }],
          counts: [{ $count: "total" }],
        },
      },
    ]);

    const total = counts[0]?.total ?? 0;
    return res.json({
      success: true,
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

const getCourtBySlug = async (req, res, next) => {
  try {
    const visibility = res.locals.includeInactive ? {} : { isActive: true };
    const court = await Court.findOne({ slug: req.params.slug, ...visibility })
      .populate({ path: "facilityId", match: visibility })
      .lean();

    if (!court?.facilityId) {
      return res.status(404).json({ success: false, message: "Không tìm thấy sân" });
    }

    return res.json({ success: true, data: court });
  } catch (error) {
    return next(error);
  }
};

const findActiveFacility = async (facilityId) => {
  const facility = await Facility.findById(facilityId).select("slug isActive");
  if (!facility) throw catalogError(404, "Không tìm thấy cơ sở");
  if (!facility.isActive) throw catalogError(409, "Cơ sở đã ẩn");
  return facility;
};

const hasCurrentOrUpcomingBooking = (courtId) => {
  const { date, time } = getVietnamTime();
  return Booking.exists({
    courtId,
    status: { $in: ["PENDING", "CONFIRMED"] },
    $or: [{ date: { $gt: date } }, { date, endTime: { $gt: time } }],
  });
};

const createCourt = async (req, res) => {
  const facility = await findActiveFacility(req.body.facilityId);
  const { name, slug = slugFromName(facility.slug + " " + name) } = req.body;
  const court = await Court.create({ ...req.body, slug });
  return res.status(201).json({ success: true, data: court });
};

const updateCourt = async (req, res) => {
  const court = await Court.findById(req.params.id);
  if (!court) throw catalogError(404, "Không tìm thấy sân");

  if (req.body.facilityId && !court.facilityId.equals(req.body.facilityId)) {
    await findActiveFacility(req.body.facilityId);
    if (await hasCurrentOrUpcomingBooking(court._id)) {
      throw catalogError(409, "Không thể chuyển sân vì còn đơn đang chơi hoặc sắp tới");
    }
  }

  court.set(req.body);
  await court.save({ validateModifiedOnly: true });
  return res.json({ success: true, data: court });
};

const deleteCourt = async (req, res) => {
  const court = await Court.findById(req.params.id);
  if (!court) throw catalogError(404, "Không tìm thấy sân");

  if (court.isActive) {
    if (await hasCurrentOrUpcomingBooking(court._id)) {
      throw catalogError(409, "Sân còn đơn đang chơi hoặc sắp tới");
    }
    court.isActive = false;
    await court.save({ validateModifiedOnly: true });
  }

  return res.json({ success: true, data: court });
};

const uploadCourtImages = async (req, res, next) => {
  const activeCourt = { _id: req.params.id, isActive: true };
  try {
    if (!await Court.exists(activeCourt)) throw catalogError(404, "Không tìm thấy sân đang hiển thị");

    const { urls, publicIds } = await uploadCourtImageBatch(req.params.id, req.files);
    let court;
    try {
      court = await Court.findOneAndUpdate(activeCourt, { $push: { images: { $each: urls } } }, { new: true });
    } catch (error) {
      // MongoDB có thể đã ghi thành công trước khi kết nối bị ngắt.
      try {
        court = await Court.findOne({ _id: req.params.id, images: { $all: urls } });
      } catch {
        console.error("Chưa xác định được trạng thái lưu ảnh Cloudinary:", publicIds);
        throw error;
      }
      if (!court) {
        await removeCourtImages(publicIds);
        throw error;
      }
    }

    if (!court) {
      await removeCourtImages(publicIds);
      throw catalogError(404, "Không tìm thấy sân đang hiển thị");
    }

    return res.json({ success: true, data: court });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getCourts,
  getCourtBySlug,
  createCourt,
  updateCourt,
  uploadCourtImages,
  deleteCourt,
};
