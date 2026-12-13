const Crop = require("../models/Crop");

exports.createCrop = async (req, res) => {
  // 1. Read listing fields from the farmer; never accept internal stock holds.
  const { name, price, quantity, location, image } = req.body || {};
  if (typeof name !== "string" || !name.trim() || typeof location !== "string" || !location.trim() ||
      typeof price !== "number" || !Number.isFinite(price) || price <= 0 ||
      !Number.isSafeInteger(Math.round(price * 100)) || Math.round(price * 100) < 1 ||
      Math.abs(price * 100 - Math.round(price * 100)) > 0.000001 ||
      !Number.isSafeInteger(quantity) || quantity < 1 || !Number.isSafeInteger(Math.round(price * 100) * quantity) ||
      (image !== undefined && typeof image !== "string")) {
    return res.status(400).json({ message: "Enter a name, location, valid price and positive whole-number quantity." });
  }
  try {
    // 2. Store a marketplace listing owned by the authenticated farmer.
    const crop = await Crop.create({ name: name.trim(), price, quantity, location: location.trim(), image, farmer: req.user.id, isContractCrop: false });
    // 3. Return the newly created listing without internal holds.
    const result = crop.toObject();
    delete result.reservations;
    return res.status(201).json(result);
  } catch {
    return res.status(500).json({ message: "Unable to create the crop listing." });
  }
};

exports.getCrops = async (_req, res) => {
  try {
    // 1. A visitor requests listings. 2. Calculate available stock from unexpired holds.
    const crops = await Crop.find({ isContractCrop: false }).populate("farmer", "name location").lean();
    const now = Date.now();
    const listings = crops.map(({ reservations = [], ...crop }) => ({
      ...crop,
      quantity: Math.max(0, crop.quantity - reservations.reduce((sum, hold) =>
        new Date(hold.expiresAt).getTime() > now ? sum + hold.quantity : sum, 0)),
    }));
    // 3. Return availability, never buyer or reservation details.
    return res.json(listings);
  } catch {
    return res.status(500).json({ message: "Unable to load crop listings." });
  }
};

exports.getMyCrops = async (req, res) => {
  try {
    // 1. The farmer requests their crops. 2. Load their own listings without internal holds.
    const crops = await Crop.find({ farmer: req.user.id }).select("-reservations");
    // 3. Return their listed quantities.
    return res.json(crops);
  } catch {
    return res.status(500).json({ message: "Unable to load your crop listings." });
  }
};
