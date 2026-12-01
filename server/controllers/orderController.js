const Order = require("../models/Order");
const Crop = require("../models/Crop");
const AppError = require("../utils/AppError");
const { asyncHandler } = require("../middleware/errorMiddleware");
const { requireNumber } = require("../utils/validate");

/**
 * Price a set of cart lines from the database.
 *
 * Shared by order creation and payment-order creation so the amount the buyer
 * is charged and the amount stored on the order are always computed from the
 * same source of truth. Returns the priced items plus the subtotal.
 */
const priceItems = async (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw AppError.badRequest("Your cart is empty");
  }
  if (items.length > 50) {
    throw AppError.badRequest("An order can contain at most 50 line items");
  }

  const priced = [];

  for (const raw of items) {
    if (!raw || !raw.crop) throw AppError.badRequest("Each cart item needs a crop id");

    const quantity = requireNumber(raw.quantity, "Quantity", { min: 0.01, max: 100000 });
    const crop = await Crop.findById(raw.crop);

    if (!crop || !crop.isActive) {
      throw AppError.badRequest("One of the selected crops is no longer available");
    }
    if (crop.isContractCrop) {
      throw AppError.badRequest(`"${crop.name}" is a contract crop and cannot be bought directly`);
    }
    if (crop.quantity < quantity) {
      throw AppError.badRequest(
        `Only ${crop.quantity} ${crop.unit} of "${crop.name}" is available`
      );
    }

    const lineTotal = Math.round(crop.price * quantity * 100) / 100;

    priced.push({
      crop: crop._id,
      name: crop.name,
      unit: crop.unit,
      quantity,
      unitPrice: crop.price,
      lineTotal,
      farmer: crop.farmer,
    });
  }

  const subtotal = Math.round(priced.reduce((sum, item) => sum + item.lineTotal, 0) * 100) / 100;

  return { items: priced, subtotal };
};

// ✅ Create an order — totals come from the database, never the request body
exports.createOrder = asyncHandler(async (req, res) => {
  const { items, subtotal } = await priceItems(req.body.items);

  const order = await Order.create({
    user: req.user._id,
    items,
    subtotal,
    totalAmount: subtotal,
    status: "pending", // flipped to "paid" only once a captured payment is verified
    shippingAddress: req.body.shippingAddress,
  });

  res.status(201).json({ success: true, order });
});

// ✅ A buyer's order history
exports.getOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({ user: req.user._id })
    .populate("items.crop", "name image")
    .sort({ createdAt: -1 });

  res.json({ success: true, count: orders.length, orders });
});

// ✅ A single order (owner or admin)
exports.getOrder = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id).populate("items.crop", "name image");
  if (!order) throw AppError.notFound("Order not found");

  const mine = String(order.user) === String(req.user._id);
  if (!mine && req.user.role !== "admin") throw AppError.forbidden();

  res.json({ success: true, order });
});

// 🧑‍🌾 Farmer view: order lines that belong to this farmer
exports.getReceivedOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({ "items.farmer": req.user._id })
    .populate("user", "name email")
    .populate("items.crop", "name image")
    .sort({ createdAt: -1 });

  res.json({ success: true, count: orders.length, orders });
});

module.exports.priceItems = priceItems;
