const mongoose = require("mongoose");
const Crop = require("../models/Crop");
const { heldQuantityExpression, withAvailability } = require("../services/cropAvailability");

const validListing = ({ name, price, quantity, location, image }, minQuantity = 1) =>
  typeof name === "string" && name.trim().length > 0 && name.trim().length <= 100 &&
  typeof location === "string" && location.trim().length > 0 && location.trim().length <= 150 &&
  typeof price === "number" && Number.isFinite(price) && price > 0 &&
  Number.isSafeInteger(Math.round(price * 100)) && Math.round(price * 100) >= 1 &&
  Math.abs(price * 100 - Math.round(price * 100)) <= 0.000001 &&
  Number.isSafeInteger(quantity) && quantity >= minQuantity && Number.isSafeInteger(Math.round(price * 100) * quantity) &&
  (image === undefined || typeof image === "string");

exports.createCrop = async (req, res) => {
  // 1. Read listing fields from the farmer; never accept internal stock holds.
  const { name, price, quantity, location, image } = req.body || {};
  if (!validListing({ name, price, quantity, location, image })) {
    return res.status(400).json({ message: "Enter a name, location, valid price and positive whole-number quantity." });
  }
  try {
    // 2. Store a marketplace listing owned by the authenticated farmer.
    const crop = await Crop.create({ name: name.trim(), price, quantity, location: location.trim(), image, farmer: req.user.id, isContractCrop: false });
    // 3. Return the newly created listing without internal holds.
    return res.status(201).json(withAvailability(crop.toObject()));
  } catch {
    return res.status(500).json({ message: "Unable to create the crop listing." });
  }
};

exports.getCrops = async (_req, res) => {
  try {
    // 1. A visitor requests listings. 2. Calculate available stock from unexpired holds.
    const crops = await Crop.find({ isContractCrop: false }).populate("farmer", "name location").lean();
    const now = Date.now();
    const listings = crops.map((crop) => {
      const { heldQuantity, availableQuantity, ...listing } = withAvailability(crop, now);
      return { ...listing, quantity: availableQuantity };
    });
    // 3. Return availability, never buyer or reservation details.
    return res.json(listings);
  } catch {
    return res.status(500).json({ message: "Unable to load crop listings." });
  }
};

exports.getMyCrops = async (req, res) => {
  try {
    // 1. The farmer requests their crops. 2. Calculate their held and available quantities.
    const crops = await Crop.find({ farmer: req.user.id, isContractCrop: false }).lean();
    const now = Date.now();
    // 3. Return aggregate counts, never buyer or reservation details.
    return res.json(crops.map((crop) => withAvailability(crop, now)));
  } catch {
    return res.status(500).json({ message: "Unable to load your crop listings." });
  }
};

exports.updateCrop = async (req, res) => {
  // 1. Validate the farmer's listing fields and identifier; ignore ownership and holds in the body.
  const { name, price, quantity, location } = req.body || {};
  if (!mongoose.isValidObjectId(req.params.id) || !validListing({ name, price, quantity, location }, 0)) {
    return res.status(400).json({ message: "Enter a valid crop, location, price and non-negative whole-number quantity." });
  }
  try {
    // 2. Atomically update only this farmer's marketplace crop if active holds fit the new total.
    const owner = { _id: req.params.id, farmer: req.user._id, isContractCrop: false };
    const crop = await Crop.findOneAndUpdate({ ...owner, $expr: { $gte: [quantity, heldQuantityExpression(new Date())] } },
      { $set: { name: name.trim(), price, quantity, location: location.trim() } }, { new: true });
    if (!crop) {
      const exists = await Crop.exists(owner);
      return res.status(exists ? 409 : 404).json({ message: exists ? "Total quantity cannot be lower than currently held stock. Refresh and try again." : "Crop listing not found." });
    }
    // 3. Return the updated crop and aggregate availability.
    return res.json(withAvailability(crop.toObject()));
  } catch {
    return res.status(500).json({ message: "Unable to update the crop listing." });
  }
};

exports.deleteCrop = async (req, res) => {
  // 1. Validate the listing ID supplied by the farmer.
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "A valid crop ID is required." });
  try {
    // 2. Remove only the farmer's own marketplace listing, and only if no active holds remain.
    const owner = { _id: req.params.id, farmer: req.user._id, isContractCrop: false };
    const crop = await Crop.findOneAndDelete({ ...owner, $expr: { $eq: [heldQuantityExpression(new Date()), 0] } });
    if (!crop) {
      const exists = await Crop.exists(owner);
      return res.status(exists ? 409 : 404).json({ message: exists ? "This listing has active stock holds. Try again after they expire." : "Crop listing not found." });
    }
    // 3. Confirm removal; prior requests retain their saved item snapshots.
    return res.json({ message: "Crop listing removed." });
  } catch {
    return res.status(500).json({ message: "Unable to remove the crop listing." });
  }
};
