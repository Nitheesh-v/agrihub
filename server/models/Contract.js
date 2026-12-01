const mongoose = require("mongoose");

const RISK_STAGES = ["sowing", "growth", "harvest"];
const CONTRACT_STATUSES = [
  "draft",
  "open",
  "approved",
  "active",
  "completed",
  "cancelled",
  "failed",
];

const contractSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    title: { type: String, trim: true, maxlength: 160 },

    cropName: {
      type: String,
      required: [true, "Crop name is required"],
      trim: true,
      maxlength: 120,
    },

    quantity: {
      type: Number,
      required: [true, "Quantity is required"],
      min: [0.01, "Quantity must be greater than zero"],
    },

    unit: {
      type: String,
      enum: ["kg", "quintal", "tonne", "piece", "dozen"],
      default: "kg",
    },

    price: {
      type: Number,
      required: [true, "Price per unit is required"],
      min: [0, "Price cannot be negative"],
    },

    location: {
      type: String,
      required: [true, "Location is required"],
      trim: true,
      maxlength: 160,
    },

    description: { type: String, trim: true, maxlength: 2000 },

    startDate: Date,
    expectedHarvestDate: Date,

    applicants: [
      {
        farmer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        status: {
          type: String,
          enum: ["pending", "approved", "rejected", "withdrawn"],
          default: "pending",
        },
        appliedAt: { type: Date, default: Date.now },
        reviewedAt: Date,
        note: String,
      },
    ],

    status: {
      type: String,
      enum: CONTRACT_STATUSES,
      default: "open",
      index: true,
    },

    /**
     * Money state.
     *
     * Every one of these paths MUST be declared. Mongoose silently drops
     * assignments to undeclared paths, which previously meant
     * `payment.remainingAmount` was `undefined` on every read — so the
     * "amount exceeds remaining" guard never fired and contracts never
     * auto-completed.
     *
     * All values are whole rupees.
     */
    payment: {
      /** quantity * price — the contract's face value. */
      totalAmount: { type: Number, default: 0, min: 0 },
      /** Sum of funded stages + final settlement actually captured. */
      fundedAmount: { type: Number, default: 0, min: 0 },
      /** totalAmount - fundedAmount, recomputed on every settlement. */
      remainingAmount: { type: Number, default: 0, min: 0 },
      /** What is still owed to the farmer at harvest. */
      finalPayable: { type: Number, default: 0, min: 0 },
    },

    paymentSchedule: [
      {
        stage: { type: String, enum: RISK_STAGES, required: true },
        amount: { type: Number, required: true, min: 0 },
        status: {
          type: String,
          enum: ["pending", "paid"],
          default: "pending",
        },
        dueDate: Date,
        paidAt: Date,
        payment: { type: mongoose.Schema.Types.ObjectId, ref: "Payment" },
      },
    ],

    paymentHistory: [
      {
        type: {
          type: String,
          enum: ["advance", "installment", "sowing", "growth", "harvest", "final"],
          required: true,
        },
        amount: { type: Number, required: true, min: 0 },
        date: { type: Date, default: Date.now },
        payment: { type: mongoose.Schema.Types.ObjectId, ref: "Payment" },
        razorpayPaymentId: String,
      },
    ],

    riskSharing: {
      enabled: { type: Boolean, default: false },
      farmerPercentage: { type: Number, min: 0, max: 100, default: 0 },
      companyPercentage: { type: Number, min: 0, max: 100, default: 0 },
    },

    insurance: {
      provider: { type: String, trim: true, maxlength: 160 },
      coverageAmount: { type: Number, min: 0 },
      status: {
        type: String,
        enum: ["none", "requested", "active", "claimed", "expired"],
        default: "none",
      },
      policyNumber: String,
    },

    readyForSale: { type: Boolean, default: false },
    readyForSaleAt: Date,
    readyForSaleBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    agreement: {
      text: String,
      version: { type: Number, default: 1 },
      isSigned: { type: Boolean, default: false },
      farmerSigned: { type: Boolean, default: false },
      companySigned: { type: Boolean, default: false },
      farmerSignedAt: Date,
      companySignedAt: Date,
      signedAt: Date,
      generatedAt: Date,
    },

    completedAt: Date,
    cancelledAt: Date,
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Farmer dashboard / "my applications": contracts where this farmer applied.
contractSchema.index({ "applicants.farmer": 1, status: 1 });
// Company dashboard: newest contracts for one company.
contractSchema.index({ company: 1, createdAt: -1 });
// Open contract board.
contractSchema.index({ status: 1, createdAt: -1 });

/** The one applicant that was approved, if any. */
contractSchema.virtual("approvedFarmer").get(function () {
  return this.applicants?.find((a) => a.status === "approved") || null;
});

/**
 * Recompute derived money fields from paymentHistory.
 *
 * Keeping this in one place means the contract's money state can never drift
 * from the ledger, which is what kept happening when five different handlers
 * each edited `remainingAmount` by hand.
 */
contractSchema.methods.recalculatePayments = function recalculatePayments() {
  const history = this.paymentHistory || [];
  const funded = history.reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
  const total = Number(this.payment.totalAmount || 0);

  this.payment.fundedAmount = funded;
  this.payment.remainingAmount = Math.max(total - funded, 0);
  this.payment.finalPayable = this.payment.remainingAmount;

  return this.payment;
};

/** True once every scheduled stage has been funded. */
contractSchema.methods.allStagesPaid = function allStagesPaid() {
  const schedule = this.paymentSchedule || [];
  return schedule.length > 0 && schedule.every((s) => s.status === "paid");
};

/** Whether this user is the owning company of the contract. */
contractSchema.methods.isOwnedBy = function isOwnedBy(userId) {
  return Boolean(userId) && String(this.company?._id || this.company) === String(userId);
};

/** Whether this user is the approved farmer on the contract. */
contractSchema.methods.isApprovedFarmer = function isApprovedFarmer(userId) {
  if (!userId) return false;
  const applicant = this.applicants?.find(
    (a) => String(a.farmer?._id || a.farmer) === String(userId)
  );
  return applicant?.status === "approved";
};

module.exports = mongoose.model("Contract", contractSchema);
module.exports.CONTRACT_STATUSES = CONTRACT_STATUSES;
module.exports.RISK_STAGES = RISK_STAGES;
