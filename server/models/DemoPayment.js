const mongoose = require("mongoose");

const demoPaymentSchema = new mongoose.Schema({
  targetKey: { type: String, required: true },
  payer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  kind: { type: String, enum: ["marketplace", "contract-stage", "contract-final"], required: true },
  order: { type: mongoose.Schema.Types.ObjectId, ref: "Order" },
  contract: { type: mongoose.Schema.Types.ObjectId, ref: "Contract" },
  stageId: { type: mongoose.Schema.Types.ObjectId },
  amountPaise: { type: Number, required: true },
  gatewayOrderId: String,
  gatewayPaymentId: String,
  status: { type: String, enum: ["creating", "ready", "failed", "verified"], default: "creating" },
}, { timestamps: true });

demoPaymentSchema.index({ targetKey: 1 }, { unique: true });
demoPaymentSchema.index({ gatewayOrderId: 1 }, { unique: true, sparse: true });
demoPaymentSchema.index({ gatewayPaymentId: 1 }, { unique: true, sparse: true });
module.exports = mongoose.model("DemoPayment", demoPaymentSchema);
