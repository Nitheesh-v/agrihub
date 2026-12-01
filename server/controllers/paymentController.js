const Order = require("../models/Order");
const Crop = require("../models/Crop");
const Payment = require("../models/Payment");
const AppError = require("../utils/AppError");
const { asyncHandler } = require("../middleware/errorMiddleware");
const razorpay = require("../services/razorpayService");
const { priceItems } = require("./orderController");

/**
 * Step 1 — create a Razorpay order for a cart.
 *
 * The amount is calculated from the database using the same `priceItems`
 * helper that order creation uses. The client's claimed total is ignored
 * entirely; previously `POST /api/payment/create { amount }` accepted any
 * number, so a ₹10,000 cart could be paid with a ₹1 order.
 */
exports.createOrderPayment = asyncHandler(async (req, res) => {
  const { items, subtotal } = await priceItems(req.body.items);

  const order = await Order.create({
    user: req.user._id,
    items,
    subtotal,
    totalAmount: subtotal,
    status: "pending",
    shippingAddress: req.body.shippingAddress,
  });

  let created;
  try {
    created = await razorpay.createOrder({
      amount: subtotal,
      receipt: `order_${order._id}`,
      notes: { orderId: String(order._id), buyerId: String(req.user._id) },
    });
  } catch (err) {
    // Don't leave an unpayable order behind if Razorpay rejects the request.
    order.status = "cancelled";
    order.cancelledAt = new Date();
    await order.save();
    throw err;
  }

  const payment = await Payment.create({
    purpose: "order",
    order: order._id,
    payer: req.user._id,
    amount: subtotal,
    amountPaise: created.amountPaise,
    razorpayOrderId: created.order.id,
  });

  order.payment = payment._id;
  await order.save();

  res.status(201).json({
    success: true,
    order: { id: order._id, totalAmount: subtotal },
    payment: {
      keyId: razorpay.publicKeyId(),
      razorpayOrderId: created.order.id,
      amount: created.amountPaise,
      currency: "INR",
    },
  });
});

/**
 * Step 2 — verify the checkout callback and settle the order.
 *
 * Three independent checks, all of which the previous implementation skipped
 * at least one of:
 *   1. the Razorpay order id must match a Payment *we* created,
 *   2. the HMAC signature must be valid (constant-time compare),
 *   3. the amount actually paid must equal the amount we asked for.
 */
exports.verifyOrderPayment = asyncHandler(async (req, res) => {
  const {
    razorpay_order_id: razorpayOrderId,
    razorpay_payment_id: razorpayPaymentId,
    razorpay_signature: razorpaySignature,
  } = req.body;

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    throw AppError.badRequest("Incomplete payment callback");
  }

  const payment = await Payment.findOne({ razorpayOrderId });
  if (!payment) throw AppError.notFound("Unknown payment reference");

  if (String(payment.payer) !== String(req.user._id)) {
    throw AppError.forbidden("This payment belongs to another account");
  }

  // Idempotent: a retried callback must not double-settle.
  if (payment.status === "paid") {
    const existing = await Order.findById(payment.order);
    return res.json({ success: true, message: "Payment already verified", order: existing });
  }

  const validSignature = razorpay.verifySignature({
    razorpayOrderId,
    razorpayPaymentId,
    signature: razorpaySignature,
  });

  if (!validSignature) {
    payment.status = "failed";
    payment.failureReason = "Signature mismatch";
    await payment.save();
    throw AppError.badRequest("Payment signature is invalid");
  }

  // Confirm with Razorpay that the money really was captured, and for how much.
  const remote = await razorpay.fetchPayment(razorpayPaymentId);

  if (!remote) {
    throw new AppError(502, "Could not confirm the payment with Razorpay. Please retry.");
  }

  if (String(remote.order_id) !== String(razorpayOrderId)) {
    throw AppError.badRequest("Payment does not belong to this order");
  }

  if (Number(remote.amount) !== Number(payment.amountPaise)) {
    payment.status = "failed";
    payment.failureReason = `Amount mismatch: expected ${payment.amountPaise}, got ${remote.amount}`;
    await payment.save();
    throw AppError.badRequest("Paid amount does not match the order total");
  }

  if (!["captured", "authorized"].includes(remote.status)) {
    throw AppError.badRequest(`Payment is ${remote.status}, not captured`);
  }

  payment.status = "paid";
  payment.razorpayPaymentId = razorpayPaymentId;
  payment.razorpaySignature = razorpaySignature;
  payment.capturedAt = new Date();
  await payment.save();

  const order = await Order.findById(payment.order);
  if (!order) throw AppError.notFound("Order not found");

  // Decrement stock now that the sale is real.
  for (const item of order.items) {
    await Crop.updateOne(
      { _id: item.crop, quantity: { $gte: item.quantity } },
      { $inc: { quantity: -item.quantity } }
    );
  }

  order.status = "paid";
  order.paidAt = new Date();
  await order.save();

  res.json({ success: true, message: "Payment verified and order placed", order });
});

/** Public config the browser needs to open checkout. */
exports.getPaymentConfig = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    configured: razorpay.isConfigured(),
    keyId: razorpay.isConfigured() ? razorpay.publicKeyId() : null,
  });
});
