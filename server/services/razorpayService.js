const crypto = require("crypto");
const Razorpay = require("razorpay");
const { env } = require("../config/env");
const AppError = require("../utils/AppError");
const logger = require("../utils/logger");

let client = null;

/** Lazily construct the SDK so the app boots without payment keys in dev. */
const getClient = () => {
  if (client) return client;

  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_SECRET) {
    throw new AppError(
      503,
      "Payments are not configured on this server. Set RAZORPAY_KEY_ID and RAZORPAY_SECRET."
    );
  }

  client = new Razorpay({
    key_id: env.RAZORPAY_KEY_ID,
    key_secret: env.RAZORPAY_SECRET,
  });

  return client;
};

const isConfigured = () => Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_SECRET);

/** Public key id — safe to hand to the browser. Never expose the secret. */
const publicKeyId = () => env.RAZORPAY_KEY_ID;

const toPaise = (rupees) => Math.round(Number(rupees) * 100);

/**
 * Create a Razorpay order.
 *
 * `amount` is always computed server-side by the caller; it is never taken
 * from a request body. Razorpay rejects orders below ₹1.
 */
const createOrder = async ({ amount, receipt, notes }) => {
  const amountPaise = toPaise(amount);

  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    throw AppError.badRequest("Payment amount must be at least ₹1");
  }

  // Razorpay's per-order cap for standard checkout.
  if (amountPaise > 500000_00) {
    throw AppError.badRequest(
      "Payment amount exceeds Razorpay's ₹5,00,000 limit. Split this into smaller payments."
    );
  }

  const order = await getClient().orders.create({
    amount: amountPaise,
    currency: "INR",
    receipt,
    notes: notes || {},
  });

  return { order, amountPaise };
};

/**
 * Verify a Razorpay checkout callback signature.
 *
 * Uses a constant-time comparison — `===` on hex strings leaks timing
 * information, which is a real (if narrow) oracle against the HMAC.
 */
const verifySignature = ({ razorpayOrderId, razorpayPaymentId, signature }) => {
  if (!razorpayOrderId || !razorpayPaymentId || !signature) return false;

  const expected = crypto
    .createHmac("sha256", env.RAZORPAY_SECRET || "")
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(String(signature), "utf8");

  if (expectedBuf.length !== actualBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
};

/**
 * Fetch a payment from Razorpay to confirm it was actually captured.
 *
 * Signature verification proves the callback came from Razorpay; it does not
 * prove the money settled. Belt and braces for anything marked `paid`.
 */
const fetchPayment = async (razorpayPaymentId) => {
  try {
    return await getClient().payments.fetch(razorpayPaymentId);
  } catch (err) {
    logger.error("Failed to fetch Razorpay payment", {
      razorpayPaymentId,
      error: err.message,
    });
    return null;
  }
};

module.exports = {
  isConfigured,
  publicKeyId,
  toPaise,
  createOrder,
  verifySignature,
  fetchPayment,
};
