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
