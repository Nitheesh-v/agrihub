const Crop = require("../models/Crop");
const Order = require("../models/Order");

const requestIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fingerprint = (items) => items
  .map((item) => `${String(item.crop).toLowerCase()}:${item.quantity}:${Math.round((item.expectedPrice ?? item.price) * 100)}`)
  .sort().join("|");

const respondToExisting = (res, order, requestedItems) => {
  if (fingerprint(order.items) !== fingerprint(requestedItems)) {
    return res.status(409).json({ message: "This request ID was already used for different items." });
  }
  return res.status(200).json({ message: "Order request already received.", order });
};

exports.createOrder = async (req, res) => {
  // 1. Validate the buyer's request; never trust client prices, totals, or statuses.
  const { items, requestId } = req.body || {};
  if (typeof requestId !== "string" || !requestIdPattern.test(requestId) || !Array.isArray(items) || items.length < 1 || items.length > 50) {
    return res.status(400).json({ message: "Provide a valid request ID and 1 to 50 items." });
  }
  const requestedItems = [];
  const seen = new Set();
  for (const item of items) {
    if (!item || typeof item.crop !== "string" || !/^[0-9a-f]{24}$/i.test(item.crop) ||
        typeof item.expectedPrice !== "number" || !Number.isFinite(item.expectedPrice) || item.expectedPrice <= 0 ||
        !Number.isSafeInteger(Math.round(item.expectedPrice * 100)) || Math.round(item.expectedPrice * 100) < 1 ||
        Math.abs(item.expectedPrice * 100 - Math.round(item.expectedPrice * 100)) > 0.000001 ||
        !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 1000000) {
      return res.status(400).json({ message: "Each item needs a valid crop and a positive whole-number quantity." });
    }
    const crop = item.crop.toLowerCase();
    if (seen.has(crop)) return res.status(400).json({ message: "A crop can appear only once per request." });
    seen.add(crop);
    requestedItems.push({ crop, quantity: item.quantity, expectedPrice: item.expectedPrice });
  }

  const requestKey = `${req.user._id}:${requestId.toLowerCase()}`;
  try {
    // 2. Reuse retries, then calculate the request from current marketplace listings.
    const existing = await Order.findOne({ requestKey });
    if (existing) return respondToExisting(res, existing, requestedItems);

    const crops = await Crop.find({ _id: { $in: requestedItems.map((item) => item.crop) }, isContractCrop: false });
    const cropById = new Map(crops.map((crop) => [String(crop._id), crop]));
    let totalPaise = 0;
    const pricedItems = [];
    for (const item of requestedItems) {
      const crop = cropById.get(item.crop);
      if (!crop || !Number.isFinite(crop.quantity) || crop.quantity < item.quantity) {
        return res.status(409).json({ message: "A crop is unavailable or the requested quantity exceeds its listing." });
      }
      const pricePaise = Math.round(crop.price * 100);
      if (!Number.isFinite(crop.price) || crop.price <= 0 || !Number.isSafeInteger(pricePaise) || pricePaise < 1 ||
          Math.abs(crop.price * 100 - pricePaise) > 0.000001 || !Number.isSafeInteger(totalPaise + pricePaise * item.quantity)) {
        return res.status(409).json({ message: "A crop has an invalid price. Please contact the farmer." });
      }
      if (pricePaise !== Math.round(item.expectedPrice * 100)) {
        return res.status(409).json({ message: "A crop price changed. Remove it from your cart and add it again to review the current price." });
      }
      totalPaise += pricePaise * item.quantity;
      pricedItems.push({ crop: crop._id, name: crop.name, quantity: item.quantity, price: pricePaise / 100 });
    }
    const order = await Order.create({ user: req.user._id, items: pricedItems, totalAmount: totalPaise / 100, status: "pending", requestKey });

    // 3. Confirm this is an unpaid request, not a completed purchase.
    return res.status(201).json({ message: "Order request submitted; payment and availability are not confirmed.", order });
  } catch (error) {
    // The unique request key makes simultaneous retries return the same order.
    if (error.code === 11000) {
      try {
        const existing = await Order.findOne({ requestKey });
        if (existing) return respondToExisting(res, existing, requestedItems);
      } catch { /* Return a safe error below. */ }
    }
    return res.status(500).json({ message: "Unable to submit the order request. Please retry." });
  }
};

exports.getOrders = async (req, res) => {
  try {
    // 1. The authenticated buyer requests their own orders.
    // 2. Load only that buyer's order records.
    const orders = await Order.find({ user: req.user._id }).select("-requestKey")
      .populate("items.crop", "name").sort({ createdAt: -1 });
    // 3. Return the order history to the buyer.
    return res.json(orders);
  } catch (error) {
    return res.status(500).json({ message: "Unable to load orders." });
  }
};
