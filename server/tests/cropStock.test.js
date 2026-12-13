const { test } = require("node:test");
const assert = require("node:assert/strict");
const Crop = require("../models/Crop");
const controller = require("../controllers/cropController");

const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(data) { this.body = data; return this; } });

test("marketplace subtracts only active holds and never returns reservation data", async (t) => {
  t.mock.method(Crop, "find", () => ({ populate: () => ({ lean: async () => [
    { name: "Rice", quantity: 10, reservations: [{ quantity: 3, expiresAt: new Date(Date.now() + 60000) }, { quantity: 5, expiresAt: new Date(Date.now() - 60000) }] },
    { name: "Corn", quantity: 1, reservations: [{ quantity: 2, expiresAt: new Date(Date.now() + 60000) }] },
    { name: "Legacy", quantity: 6 },
  ] }) }));
  const res = response();
  await controller.getCrops({}, res);
  assert.deepEqual(res.body.map((crop) => crop.quantity), [7, 0, 6]);
  assert.ok(res.body.every((crop) => !("reservations" in crop)));
});

test("farmers cannot inject holds, ownership, or contract-only status", async (t) => {
  const create = t.mock.method(Crop, "create", async (data) => ({ toObject: () => data }));
  const res = response();
  await controller.createCrop({ user: { id: "farmer" }, body: { name: " Rice ", location: "Salem", price: 20, quantity: 5,
    farmer: "attacker", isContractCrop: true, reservations: [{ quantity: 100 }] } }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(create.mock.calls[0].arguments[0].farmer, "farmer");
  assert.equal(create.mock.calls[0].arguments[0].isContractCrop, false);
  assert.equal(res.body.reservations, undefined);
  const invalid = response();
  await controller.createCrop({ user: { id: "farmer" }, body: { name: "Rice", location: "Salem", price: 1, quantity: -2 } }, invalid);
  assert.equal(invalid.statusCode, 400);
});

test("farmer listing response shows aggregate active holds without reservation identities", async (t) => {
  t.mock.method(Crop, "find", () => ({ lean: async () => [{ name: "Rice", quantity: 10, reservations: [
    { order: "secret", quantity: 3, expiresAt: new Date(Date.now() + 60000) },
    { order: "old", quantity: 2, expiresAt: new Date(Date.now() - 60000) },
  ] }] }));
  const res = response();
  await controller.getMyCrops({ user: { id: "farmer" } }, res);
  assert.equal(res.body[0].heldQuantity, 3);
  assert.equal(res.body[0].availableQuantity, 7);
  assert.equal(res.body[0].reservations, undefined);
});

test("crop updates and removals are scoped to owner and conditioned on active holds", async (t) => {
  const mongoose = require("mongoose");
  const id = new mongoose.Types.ObjectId(), owner = new mongoose.Types.ObjectId();
  const update = t.mock.method(Crop, "findOneAndUpdate", async () => ({ toObject: () => ({ quantity: 5, reservations: [] }) }));
  const remove = t.mock.method(Crop, "findOneAndDelete", async () => ({}));
  const req = { params: { id: String(id) }, user: { _id: owner }, body: { name: "Rice", location: "Salem", price: 10, quantity: 5, farmer: "other", reservations: [] } };
  let res = response();
  await controller.updateCrop(req, res);
  assert.equal(res.statusCode, 200);
  const [filter, operation] = update.mock.calls[0].arguments;
  assert.equal(filter.farmer, owner);
  assert.equal(filter.isContractCrop, false);
  assert.equal(filter.$expr.$gte[0], 5);
  assert.ok(filter.$expr.$gte[1].$sum);
  assert.equal(operation.$set.farmer, undefined);
  assert.equal(operation.$set.reservations, undefined);
  res = response();
  await controller.deleteCrop(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(remove.mock.calls[0].arguments[0].farmer, owner);
  assert.ok(remove.mock.calls[0].arguments[0].$expr.$eq);
});

test("crop mutation rejects invalid input and reports held stock without leaking ownership", async (t) => {
  const mongoose = require("mongoose");
  const id = new mongoose.Types.ObjectId(), owner = new mongoose.Types.ObjectId();
  const update = t.mock.method(Crop, "findOneAndUpdate", async () => null);
  t.mock.method(Crop, "findOneAndDelete", async () => null);
  const exists = t.mock.method(Crop, "exists", async () => true);
  const req = { params: { id: String(id) }, user: { _id: owner }, body: { name: "Rice", location: "Salem", price: 10, quantity: 0 } };
  let res = response();
  await controller.updateCrop(req, res);
  assert.equal(res.statusCode, 409);
  res = response();
  await controller.deleteCrop(req, res);
  assert.equal(res.statusCode, 409);
  exists.mock.mockImplementation(async () => null);
  res = response();
  await controller.updateCrop(req, res);
  assert.equal(res.statusCode, 404);
  req.body.quantity = -1;
  res = response();
  await controller.updateCrop(req, res);
  assert.equal(res.statusCode, 400);
  assert.equal(update.mock.calls.length, 2);
});
