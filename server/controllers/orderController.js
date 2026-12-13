const { reserveOrder } = require("../services/stockReservations");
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

    const order = await reserveOrder({ user: req.user._id, requestKey, requestedItems });

    // 3. Confirm the temporary hold, not a real purchase or payment.
    return res.status(201).json({ message: "Order request saved with a temporary stock hold; no payment was taken.", order });
  } catch (error) {
    // The unique request key makes simultaneous retries return the same order.
    if (error.code === 11000 || error.status === 409) {
      try {
        const existing = await Order.findOne({ requestKey });
        if (existing) return respondToExisting(res, existing, requestedItems);
      } catch { /* Return a safe error below. */ }
    }
    if (error.status) return res.status(error.status).json({ message: error.message });
    // Never fall back to non-transactional reservations on standalone MongoDB.
    if (error.code === 20 || error.codeName === "IllegalOperation") {
      return res.status(503).json({ message: "Stock reservations require a MongoDB replica set or sharded cluster." });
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

// Farmers see only their own line items, never another farmer's items or buyer details.
exports.getFarmerRequests = async (req, res) => {
  try {
    // 1. The authenticated farmer requests their recent marketplace activity.
    // 2. Query by the farmer snapshot and filter every order to the farmer's items.
    const orders = await Order.find({ "items.farmer": req.user._id })
      .select("items status reservationExpiresAt createdAt")
      .sort({ createdAt: -1, _id: -1 }).limit(50).lean();
    const requests = orders.map((order) => ({
      _id: order._id, createdAt: order.createdAt, status: order.status,
      reservationExpiresAt: order.reservationExpiresAt,
      items: order.items.filter((item) => String(item.farmer) === String(req.user._id))
        .map(({ name, quantity, price }) => ({ name, quantity, price })),
    })).filter((order) => order.items.length > 0);
    // 3. Return a bounded inbox without buyer identities or unrelated line items.
    return res.json(requests);
  } catch {
    return res.status(500).json({ message: "Unable to load marketplace requests." });
  }
};
