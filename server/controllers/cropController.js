const Crop = require("../models/Crop");
const AppError = require("../utils/AppError");
const { asyncHandler } = require("../middleware/errorMiddleware");
const {
  requireString,
  optionalString,
  requireNumber,
  requireEnum,
  pick,
} = require("../utils/validate");

const UNITS = ["kg", "quintal", "tonne", "piece", "dozen"];

// 👨‍🌾 Farmer adds a crop to the marketplace
exports.createCrop = asyncHandler(async (req, res) => {
  const body = pick(req.body, [
    "name",
    "price",
    "quantity",
    "unit",
    "location",
    "description",
    "image",
  ]);

  const crop = await Crop.create({
    farmer: req.user._id,
    name: requireString(body.name, "Crop name", { max: 120 }),
    price: requireNumber(body.price, "Price", { min: 0 }),
    quantity: requireNumber(body.quantity, "Quantity", { min: 0 }),
    unit: requireEnum(body.unit || "kg", UNITS, "Unit"),
    location: optionalString(body.location, "Location", { max: 160 }) || req.user.companyDetails?.city,
    description: optionalString(body.description, "Description", { max: 1000 }),
    image: optionalString(body.image, "Image URL", { max: 1000 }),
  });

  res.status(201).json({ success: true, crop });
});

// 🌍 Public marketplace listing
exports.getCrops = asyncHandler(async (req, res) => {
  const { search, location, minPrice, maxPrice, sort } = req.query;

  const query = { isContractCrop: false, isActive: true, quantity: { $gt: 0 } };

  if (search) {
    const re = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    query.$or = [{ name: re }, { description: re }];
  }
  if (location) query.location = new RegExp(String(location), "i");
  if (minPrice || maxPrice) {
    query.price = {};
    if (minPrice) query.price.$gte = Number(minPrice);
    if (maxPrice) query.price.$lte = Number(maxPrice);
  }

  const sorts = {
    newest: { createdAt: -1 },
    priceAsc: { price: 1 },
    priceDesc: { price: -1 },
    nameAsc: { name: 1 },
  };

  const crops = await Crop.find(query)
    .populate("farmer", "name companyDetails.city")
    .sort(sorts[sort] || sorts.newest)
    .limit(200);

  res.json({ success: true, count: crops.length, crops });
});

// 👨‍🌾 Farmer's own listings
exports.getMyCrops = asyncHandler(async (req, res) => {
  const crops = await Crop.find({ farmer: req.user._id }).sort({ createdAt: -1 });
  res.json({ success: true, count: crops.length, crops });
});

// 👨‍🌾 Update a listing (owner only)
exports.updateCrop = asyncHandler(async (req, res) => {
  const crop = await Crop.findById(req.params.id);
  if (!crop) throw AppError.notFound("Crop not found");

  if (String(crop.farmer) !== String(req.user._id) && req.user.role !== "admin") {
    throw AppError.forbidden("You can only edit your own listings");
  }

  const body = pick(req.body, ["name", "price", "quantity", "unit", "location", "description", "image", "isActive"]);

  if (body.name !== undefined) crop.name = requireString(body.name, "Crop name", { max: 120 });
  if (body.price !== undefined) crop.price = requireNumber(body.price, "Price", { min: 0 });
  if (body.quantity !== undefined) crop.quantity = requireNumber(body.quantity, "Quantity", { min: 0 });
  if (body.unit !== undefined) crop.unit = requireEnum(body.unit, UNITS, "Unit");
  if (body.location !== undefined) crop.location = optionalString(body.location, "Location", { max: 160 });
  if (body.description !== undefined) crop.description = optionalString(body.description, "Description", { max: 1000 });
  if (body.image !== undefined) crop.image = optionalString(body.image, "Image URL", { max: 1000 });
  if (body.isActive !== undefined) crop.isActive = Boolean(body.isActive);

  await crop.save();

  res.json({ success: true, message: "Listing updated", crop });
});

// 👨‍🌾 Remove a listing (soft delete, owner only)
exports.deleteCrop = asyncHandler(async (req, res) => {
  const crop = await Crop.findById(req.params.id);
  if (!crop) throw AppError.notFound("Crop not found");

  if (String(crop.farmer) !== String(req.user._id) && req.user.role !== "admin") {
    throw AppError.forbidden("You can only remove your own listings");
  }

  crop.isActive = false;
  await crop.save();

  res.json({ success: true, message: "Listing removed" });
});
