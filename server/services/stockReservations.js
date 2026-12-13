const mongoose = require("mongoose");
const Crop = require("../models/Crop");
const Order = require("../models/Order");

// Demo requests hold stock briefly; they do not create a real sale.
const HOLD_MS = 15 * 60 * 1000;
const conflict = (message) => Object.assign(new Error(message), { status: 409 });
const activeHolds = (now) => ({
  $filter: { input: { $ifNull: ["$reservations", []] }, as: "hold", cond: { $gt: ["$$hold.expiresAt", now] } },
});

// The crop writes and order insert must commit together. MongoDB requires a replica set or sharded cluster.
async function reserveOrder({ user, requestKey, requestedItems }) {
  const session = await mongoose.startSession();
  try {
    let order;
    await session.withTransaction(async () => {
      const now = new Date();
      const expiresAt = new Date(now.getTime() + HOLD_MS);
      const crops = await Crop.find({ _id: { $in: requestedItems.map((item) => item.crop) }, isContractCrop: false }).session(session);
      const byId = new Map(crops.map((crop) => [String(crop._id), crop]));
      let totalPaise = 0;
      const pricedItems = [];
      const orderId = new mongoose.Types.ObjectId();
      // Stable ordering also reduces conflicts between multi-crop requests.
      for (const item of [...requestedItems].sort((a, b) => a.crop.localeCompare(b.crop))) {
        const crop = byId.get(item.crop);
        if (!crop || !Number.isFinite(crop.quantity) || crop.quantity < item.quantity) {
          throw conflict("A crop is unavailable or the requested quantity exceeds its available stock.");
        }
        const pricePaise = Math.round(crop.price * 100);
        if (!Number.isFinite(crop.price) || crop.price <= 0 || !Number.isSafeInteger(pricePaise) || pricePaise < 1 ||
            Math.abs(crop.price * 100 - pricePaise) > 0.000001 || !Number.isSafeInteger(totalPaise + pricePaise * item.quantity)) {
          throw conflict("A crop has an invalid price. Please contact the farmer.");
        }
        if (pricePaise !== Math.round(item.expectedPrice * 100)) {
          throw conflict("A crop price changed. Remove it from your cart and add it again to review the current price.");
        }
        const active = activeHolds(now);
        const held = { $sum: { $map: { input: active, as: "hold", in: "$$hold.quantity" } } };
        const reserved = await Crop.findOneAndUpdate({
          _id: crop._id, isContractCrop: false, price: crop.price,
          $expr: { $gte: [{ $subtract: ["$quantity", held] }, item.quantity] },
        }, [{ $set: { reservations: { $concatArrays: [active, [{ order: orderId, quantity: item.quantity, expiresAt }]] } } }], { session, new: true, updatePipeline: true });
        if (!reserved) throw conflict("A crop is unavailable or the requested quantity exceeds its available stock.");
        totalPaise += pricePaise * item.quantity;
        pricedItems.push({ crop: crop._id, farmer: crop.farmer, name: crop.name, quantity: item.quantity, price: pricePaise / 100 });
      }
      [order] = await Order.create([{ _id: orderId, user, items: pricedItems, totalAmount: totalPaise / 100,
        status: "pending", requestKey, reservationExpiresAt: expiresAt }], { session });
    });
    return order;
  } finally {
    await session.endSession();
  }
}

module.exports = { reserveOrder, HOLD_MS };
