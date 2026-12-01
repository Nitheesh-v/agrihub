const mongoose = require("mongoose");

/**
 * A Payment is the single source of truth for "how much money is this
 * Razorpay order for, and what is it buying?".
 *
 * This model exists to close a serious hole in the previous design: every
 * verify-payment handler read `amount` from the request body, so a company
 * could send `{ amount: 1 }` and settle a ₹5,00,000 contract. The flow is now:
 *
 *   1. POST .../pay   -> server computes the amount from the database,
 *                        creates a Razorpay order, and stores a Payment row
 *                        keyed by `razorpayOrderId`.
 *   2. checkout       -> browser opens Razorpay with that order id.
 *   3. POST .../verify -> server looks the Payment up by `razorpayOrderId`,
 *                        compares the callback amount against `amountPaise`,
 *                        verifies the HMAC, and only then settles.
 *
 * The client never gets to state an amount.
 */
const paymentSchema = new mongoose.Schema(
  {
    purpose: {
      type: String,
      enum: ["order", "contract_stage", "contract_final", "contract_advance"],
      required: true,
    },

    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", index: true },
    contract: { type: mongoose.Schema.Types.ObjectId, ref: "Contract", index: true },

    /** For purpose=contract_stage: which paymentSchedule entry this funds. */
    stage: {
      type: String,
      enum: ["sowing", "growth", "harvest"],
    },

    payer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    /** Amount in rupees, as computed by the server. */
    amount: { type: Number, required: true, min: 0 },

    /** Amount in paise, exactly as sent to Razorpay. */
    amountPaise: { type: Number, required: true, min: 0 },

    currency: { type: String, default: "INR" },

    razorpayOrderId: { type: String, required: true, unique: true, index: true },
    razorpayPaymentId: { type: String, index: true },
    razorpaySignature: String,

    status: {
      type: String,
      enum: ["created", "paid", "failed", "refunded"],
      default: "created",
      index: true,
    },

    capturedAt: Date,
    failureReason: String,
  },
  { timestamps: true }
);

paymentSchema.index({ contract: 1, purpose: 1, status: 1 });

module.exports = mongoose.model("Payment", paymentSchema);
