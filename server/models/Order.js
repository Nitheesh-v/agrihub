const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  items: [{
    crop: { type: mongoose.Schema.Types.ObjectId, ref: "Crop" },
    farmer: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    name: String,
    quantity: Number,
    price: Number,
  }],
  totalAmount: { type: Number, required: true },
  status: { type: String, enum: ["pending", "demo_paid", "paid", "shipped", "delivered"], default: "pending" },
  // Older orders have no request key; new keys are unique across buyers and retries.
  requestKey: { type: String },
  reservationExpiresAt: Date, // Missing on historical requests, which never reserved stock.
  demoPayment: { type: mongoose.Schema.Types.ObjectId, ref: "DemoPayment" },
}, { timestamps: true });

orderSchema.index({ requestKey: 1 }, { unique: true, sparse: true });
// The buyer history query filters by user and sorts newest first.
orderSchema.index({ user: 1, createdAt: -1 });
// Show each farmer only requests containing their own listings.
orderSchema.index({ "items.farmer": 1, createdAt: -1 });
orderSchema.set("toJSON", { transform: (_doc, result) => { delete result.requestKey; return result; } });
module.exports = mongoose.model("Order", orderSchema);
