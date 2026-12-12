const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Crop = require("../models/Crop");
const Order = require("../models/Order");

process.env.JWT_SECRET = "test-secret-not-for-production";
const buyer = new User({ name: "Buyer", email: "buyer@example.com", password: "hash", role: "buyer", isVerified: true });
const farmer = new User({ name: "Farmer", email: "farmer@example.com", password: "hash", role: "farmer", isVerified: true });
const first = new Crop({ name: "Rice", price: 19.99, quantity: 10, isContractCrop: false });
const second = new Crop({ name: "Onion", price: 11.5, quantity: 20, isContractCrop: false });
const requestId = "ad795f78-abd3-4551-bdbd-c262f6165044";
const items = () => [{ crop: first.id, quantity: 3, expectedPrice: 19.99 }, { crop: second.id, quantity: 2, expectedPrice: 11.5 }];
const token = (user) => `Bearer ${jwt.sign({ id: user._id }, process.env.JWT_SECRET)}`;
const app = express();
app.use(express.json());
app.use("/api/orders", require("../routes/orderRoutes"));
app.use("/api/payment", require("../routes/paymentRoutes"));

const setup = (t) => {
  t.mock.method(User, "findById", (id) => ({ select: async () => [buyer, farmer].find((u) => String(u._id) === String(id)) || null }));
  const lookup = t.mock.method(Order, "findOne", async () => null);
  const crops = t.mock.method(Crop, "find", async () => [first, second]);
  const create = t.mock.method(Order, "create", async (data) => new Order(data));
  return { lookup, crops, create };
};
const submit = (data, user = buyer) => request(app).post("/api/orders").set("Authorization", token(user)).send(data);

test("order requests are server-priced and cannot be marked paid by the client", async (t) => {
  const { crops, create } = setup(t);
  const response = await submit({ items: items().map((i) => ({ ...i, price: 0.01 })), requestId, totalAmount: 0.01, status: "paid", user: farmer.id });
  assert.equal(response.status, 201);
  assert.equal(response.body.order.status, "pending");
  assert.equal(response.body.order.totalAmount, 82.97);
  assert.equal(response.body.order.requestKey, undefined);
  assert.equal(String(create.mock.calls[0].arguments[0].user), buyer.id);
  assert.equal(create.mock.calls[0].arguments[0].items[0].price, 19.99);
  assert.equal(crops.mock.calls[0].arguments[0].isContractCrop, false);
});

test("malformed, duplicated, fractional, and excessive items are rejected", async (t) => {
  setup(t);
  const invalid = [
    { items: [], requestId },
    { items: items(), requestId: "invalid" },
    { items: [{ ...items()[0], crop: { $ne: null } }], requestId },
    { items: [{ ...items()[0], quantity: -1 }], requestId },
    { items: [{ ...items()[0], quantity: 1.5 }], requestId },
    { items: [{ ...items()[0], quantity: 1000001 }], requestId },
    { items: [{ ...items()[0], expectedPrice: 1.234 }], requestId },
    { items: [{ ...items()[0], expectedPrice: 0.000000001 }], requestId },
    { items: [items()[0], items()[0]], requestId },
  ];
  for (const payload of invalid) assert.equal((await submit(payload)).status, 400);
});

test("price changes, missing listings, invalid prices and insufficient stock are rejected", async (t) => {
  const { crops, create } = setup(t);
  assert.equal((await submit({ items: [{ ...items()[0], expectedPrice: 1 }], requestId })).status, 409);
  assert.equal((await submit({ items: [{ ...items()[0], quantity: 11 }], requestId })).status, 409);
  crops.mock.mockImplementation(async () => []);
  assert.equal((await submit({ items: [items()[0]], requestId })).status, 409);
  crops.mock.mockImplementation(async () => [{ _id: first._id, price: -5, quantity: 100 }]);
  assert.equal((await submit({ items: [items()[0]], requestId })).status, 409);
  assert.equal(create.mock.calls.length, 0);
});

test("idempotent retries return the existing request and reject changed items", async (t) => {
  const { lookup, crops, create } = setup(t);
  const old = new Order({ user: buyer._id, requestKey: `${buyer.id}:${requestId}`, status: "pending", totalAmount: 82.97,
    items: [{ crop: first._id, name: first.name, quantity: 3, price: 19.99 }, { crop: second._id, name: second.name, quantity: 2, price: 11.5 }] });
  lookup.mock.mockImplementation(async () => old);
  const retry = await submit({ items: items(), requestId });
  assert.equal(retry.status, 200);
  assert.equal(retry.body.order._id, old.id);
  assert.equal(crops.mock.calls.length, 0);
  assert.equal(create.mock.calls.length, 0);
  assert.equal((await submit({ items: [{ ...items()[0], quantity: 2 }], requestId })).status, 409);
  assert.equal((await submit({ items: [{ ...items()[0], expectedPrice: 18 }], requestId })).status, 409);
});

test("concurrent duplicate-key retries return the original request", async (t) => {
  const { lookup, create } = setup(t);
  const old = new Order({ user: buyer._id, requestKey: `${buyer.id}:${requestId}`, status: "pending", totalAmount: 82.97,
    items: [{ crop: first._id, quantity: 3, price: 19.99 }, { crop: second._id, quantity: 2, price: 11.5 }] });
  let calls = 0;
  lookup.mock.mockImplementation(async () => (++calls === 1 ? null : old));
  create.mock.mockImplementation(async () => { const error = new Error("duplicate"); error.code = 11000; throw error; });
  const response = await submit({ items: items(), requestId });
  assert.equal(response.status, 200);
  assert.equal(response.body.order._id, old.id);
  assert.ok(Order.schema.indexes().some(([index, options]) => index.requestKey === 1 && options.unique && options.sparse));
});

test("order history is scoped to the current buyer", async (t) => {
  setup(t);
  let filter;
  t.mock.method(Order, "find", (query) => {
    filter = query;
    const chain = { select: () => chain, populate: () => chain, sort: async () => [] };
    return chain;
  });
  assert.equal((await request(app).get("/api/orders/my").set("Authorization", token(buyer))).status, 200);
  assert.equal(String(filter.user), buyer.id);
  assert.equal((await submit({ items: items(), requestId }, farmer)).status, 403);
  assert.equal((await request(app).post("/api/orders").send({ items: items(), requestId })).status, 401);
});

test("old payment APIs are unavailable and cannot claim payment success", async (t) => {
  setup(t);
  for (const path of ["create", "verify"]) {
    const response = await request(app).post(`/api/payment/${path}`).set("Authorization", token(buyer)).send({ amount: 1 });
    assert.equal(response.status, 503);
  }
});
