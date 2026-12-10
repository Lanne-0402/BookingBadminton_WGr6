const { matchedData } = require("express-validator");
const Facility = require("../models/Facility");
const Court = require("../models/Court");
const { literalSearch } = require("../utils/search");
const { catalogError, slugFromName } = require("../utils/catalog");

const getFacilities = async (req, res, next) => {
  try {
    const { q, district } = matchedData(req, { locations: ["query"] });
    const visibility = res.locals.includeInactive ? {} : { isActive: true };
    const filters = { ...visibility };
    if (q) filters.name = literalSearch(q);
    if (district) filters.district = district;

    const facilities = await Facility.find(filters).sort({ name: 1, _id: 1 }).lean();
    const counts = await Court.aggregate([
      { $match: { facilityId: { $in: facilities.map(({ _id }) => _id) }, ...visibility } },
      { $group: { _id: "$facilityId", courtCount: { $sum: 1 } } },
    ]);
    const countByFacility = new Map(counts.map(({ _id, courtCount }) => [String(_id), courtCount]));
    const data = facilities.map((facility) => ({
      ...facility,
      courtCount: countByFacility.get(String(facility._id)) ?? 0,
    }));

    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const getFacilityBySlug = async (req, res, next) => {
  try {
    const visibility = res.locals.includeInactive ? {} : { isActive: true };
    const facility = await Facility.findOne({ slug: req.params.slug, ...visibility }).lean();
    if (!facility) {
      return res.status(404).json({ success: false, message: "Không tìm thấy cơ sở" });
    }

    const courts = await Court.find({ facilityId: facility._id, ...visibility })
      .sort({ name: 1, _id: 1 })
      .lean();

    return res.json({ success: true, data: { ...facility, courts } });
  } catch (error) {
    return next(error);
  }
};

const createFacility = async (req, res) => {
  const { name, slug = slugFromName(name) } = req.body;
  const facility = await Facility.create({ ...req.body, slug });
  return res.status(201).json({ success: true, data: facility });
};

const updateFacility = async (req, res) => {
  const facility = await Facility.findById(req.params.id);
  if (!facility) throw catalogError(404, "Không tìm thấy cơ sở");

  facility.set(req.body);
  await facility.save({ validateModifiedOnly: true });
  return res.json({ success: true, data: facility });
};

const deleteFacility = async (req, res) => {
  const facility = await Facility.findById(req.params.id);
  if (!facility) throw catalogError(404, "Không tìm thấy cơ sở");

  if (facility.isActive) {
    if (await Court.exists({ facilityId: facility._id, isActive: true })) {
      throw catalogError(409, "Cơ sở vẫn còn sân chưa ẩn");
    }
    facility.isActive = false;
    await facility.save({ validateModifiedOnly: true });
  }

  return res.json({ success: true, data: facility });
};

module.exports = {
  getFacilities,
  getFacilityBySlug,
  createFacility,
  updateFacility,
  deleteFacility,
};
