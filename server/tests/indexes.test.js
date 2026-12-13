const { test } = require("node:test");
const assert = require("node:assert/strict");
const User = require("../models/User");
const Crop = require("../models/Crop");
const Contract = require("../models/Contract");
const Order = require("../models/Order");
const DemoPayment = require("../models/DemoPayment");
const { createIndexes } = require("../scripts/createIndexes");

function index(model, fields) {
  return model.schema.indexes().find(([keys]) => JSON.stringify(keys) === JSON.stringify(fields));
}

test("indexes cover current marketplace, contract and order history queries", () => {
  for (const [model, fields] of [
    [Crop, { isContractCrop: 1 }], [Crop, { farmer: 1 }],
    [Contract, { company: 1 }], [Contract, { status: 1 }],
    [Contract, { "applicants.farmer": 1 }], [Order, { user: 1, createdAt: -1 }], [Order, { "items.farmer": 1, createdAt: -1 }],
  ]) {
    const entry = index(model, fields);
    assert.ok(entry, `${model.modelName}: ${JSON.stringify(fields)}`);
    assert.notEqual(entry[1].unique, true);
  }
});

test("existing unique identity and retry-protection indexes remain declared", () => {
  for (const [model, fields] of [
    [User, { email: 1 }], [Order, { requestKey: 1 }],
    [DemoPayment, { targetKey: 1 }], [DemoPayment, { gatewayOrderId: 1 }],
    [DemoPayment, { gatewayPaymentId: 1 }],
  ]) assert.equal(index(model, fields)?.[1].unique, true);
  assert.equal(index(Order, { requestKey: 1 })[1].sparse, true);
  assert.equal(index(DemoPayment, { gatewayOrderId: 1 })[1].sparse, true);
  assert.equal(index(DemoPayment, { gatewayPaymentId: 1 })[1].sparse, true);
});

test("index creation is sequential, additive and stops when a build fails", async () => {
  const visited = [];
  const model = (name, fail = false) => ({ modelName: name, createIndexes: async () => {
    visited.push(name);
    if (fail) throw new Error("index build failed");
  } });
  await assert.rejects(createIndexes([model("User"), model("Crop", true), model("Contract")], () => {}), /index build failed/);
  assert.deepEqual(visited, ["User", "Crop"]);
});

test("index command disables automatic builds and disconnects after a failure", async (t) => {
  const mongoose = require("mongoose");
  const { main } = require("../scripts/createIndexes");
  const originalUri = process.env.MONGO_URI;
  process.env.MONGO_URI = "mongodb://127.0.0.1:27017/index-test";
  t.after(() => {
    if (originalUri === undefined) delete process.env.MONGO_URI;
    else process.env.MONGO_URI = originalUri;
  });
  const connect = t.mock.method(mongoose, "connect", async () => {});
  const disconnect = t.mock.method(mongoose, "disconnect", async () => {});
  t.mock.method(User, "createIndexes", async () => { throw new Error("duplicate values"); });

  await assert.rejects(main(), /duplicate values/);
  assert.equal(connect.mock.calls[0].arguments[1].autoIndex, false);
  assert.equal(disconnect.mock.callCount(), 1);
});
