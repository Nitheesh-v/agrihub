const mongoose = require("mongoose");

const cropSchema = new mongoose.Schema(
  {
    farmer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    name: String,
    price: Number,
    quantity: Number,
    location: String,
    image: String,
    // Holds are temporary and are never accepted from the frontend.
    reservations: [{
      _id: false,
      order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
      quantity: { type: Number, required: true },
      expiresAt: { type: Date, required: true },
    }],

    // 🚨 IMPORTANT
    isContractCrop: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// Support the public marketplace filter and each farmer's crop list.
cropSchema.index({ isContractCrop: 1 });
cropSchema.index({ farmer: 1 });

module.exports = mongoose.model("Crop", cropSchema);