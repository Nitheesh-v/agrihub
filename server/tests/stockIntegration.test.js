// Opt-in: MONGO_TEST_URI must point to a test replica set, never a production database.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Crop = require("../models/Crop");
const Order = require("../models/Order");
const { reserveOrder } = require("../services/stockReservations");

const uri = process.env.MONGO_TEST_URI;
test("replica set: concurrent holds, rollback, and expiry", { skip: !uri }, async () => {
  const dbName = `agrihub_stock_test_${new mongoose.Types.ObjectId().toString()}`;
  await mongoose.connect(uri, { dbName });
  try {
    await Order.createIndexes();
    const [crop, second] = await Crop.create([
      { name: "Rice", price: 20, quantity: 10, isContractCrop: false },
      { name: "Corn", price: 10, quantity: 1, isContractCrop: false },
    ]);
    const user = new mongoose.Types.ObjectId();
    const request = (key, items) => reserveOrder({ user, requestKey: key, requestedItems: items });
    const item = (c, quantity) => ({ crop: c.id, quantity, expectedPrice: c.price });
    const results = await Promise.allSettled([
      request("one", [item(crop, 7)]), request("two", [item(crop, 7)]),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(results.filter((r) => r.status === "rejected" && r.reason.status === 409).length, 1);
    assert.equal(await Order.countDocuments(), 1);
    assert.equal((await Crop.findById(crop._id)).reservations.length, 1);
    await assert.rejects(request("rollback", [item(crop, 3), item(second, 2)]), { status: 409 });
    assert.equal((await Crop.findById(crop._id)).reservations.length, 1);
    assert.equal(await Order.countDocuments(), 1);
    await Crop.updateOne({ _id: crop._id }, { $set: { "reservations.0.expiresAt": new Date(Date.now() - 1000) } });
    await request("after-expiry", [item(crop, 10)]);
    const refreshed = await Crop.findById(crop._id);
    assert.equal(refreshed.reservations.length, 1);
    assert.equal(refreshed.reservations[0].quantity, 10);
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
