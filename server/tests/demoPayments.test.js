const { test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const express = require("express");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Order = require("../models/Order");
const Contract = require("../models/Contract");
const DemoPayment = require("../models/DemoPayment");
const gateway = require("../services/demoGateway");

process.env.JWT_SECRET = "test-jwt-secret";
const demoConfig = () => {
  process.env.DEMO_PAYMENTS_ENABLED = "true";
  process.env.RAZORPAY_KEY_ID = "rzp_test_ABC123";
  process.env.RAZORPAY_SECRET = "test-secret";
};
const user = (role, name) => new User({ name, email: `${name}@example.com`, password: "hash", role, isVerified: true });
const buyer = user("buyer", "buyer");
const other = user("buyer", "other");
const company = user("company", "company");
const farmer = user("farmer", "farmer");
const auth = (account) => `Bearer ${jwt.sign({ id: account._id }, process.env.JWT_SECRET)}`;
const app = express();
app.use(express.json());
app.use("/api/payment", require("../routes/paymentRoutes"));
const setup = (t) => {
  demoConfig();
  t.mock.method(User, "findById", (id) => ({ select: async () => [buyer, other, company, farmer].find((account) => String(account._id) === String(id)) || null }));
};
const post = (path, account, data) => request(app).post(`/api/payment${path}`).set("Authorization", auth(account)).send(data);
const signature = (orderId, paymentId) => crypto.createHmac("sha256", "test-secret").update(`${orderId}|${paymentId}`).digest("hex");
const details = (record) => ({ demoPaymentId: record.id, razorpay_order_id: record.gatewayOrderId, razorpay_payment_id: "pay_test123", razorpay_signature: signature(record.gatewayOrderId, "pay_test123") });
const testOrder = () => new Order({ user: buyer._id, items: [], totalAmount: 120.5, status: "pending" });
const testContract = () => new Contract({ company: company._id, cropName: "Rice", location: "Test", status: "active", agreement: { isSigned: true }, readyForSale: true, payment: { totalAmount: 1000 }, paymentSchedule: [{ stage: "sowing", amount: 300 }, { stage: "growth", amount: 200 }] });
const receipt = (data) => new DemoPayment({ targetKey: "order:demo", payer: buyer._id, kind: "marketplace", amountPaise: 12050, gatewayOrderId: "order_test123", status: "ready", ...data });

test("test checkout requires test keys and rejects live keys or an explicit pause", async (t) => {
  setup(t);
  assert.deepEqual((await request(app).get("/api/payment/demo-status").set("Authorization", auth(buyer))).body, { enabled: true, mode: "test" });
  delete process.env.DEMO_PAYMENTS_ENABLED;
  assert.equal((await request(app).get("/api/payment/demo-status").set("Authorization", auth(buyer))).body.enabled, true);
  process.env.RAZORPAY_KEY_ID = "rzp_live_ABC123";
  assert.equal((await request(app).get("/api/payment/demo-status").set("Authorization", auth(buyer))).body.enabled, false);
  assert.equal((await post("/demo/create", buyer, { kind: "marketplace", orderId: testOrder().id })).status, 503);
  process.env.RAZORPAY_KEY_ID = "rzp_test_ABC123";
  process.env.DEMO_PAYMENTS_ENABLED = "false";
  assert.equal((await post("/demo/create", buyer, { kind: "marketplace", orderId: testOrder().id })).status, 503);
  assert.equal((await post("/demo/create", farmer, {})).status, 403);
});

test("marketplace demo checkout uses the saved buyer order and server amount", async (t) => {
  setup(t);
  const order = testOrder();
  const find = t.mock.method(Order, "findOne", async (filter) => String(filter.user) === buyer.id ? order : null);
  t.mock.method(DemoPayment, "findOne", async () => null);
  let saved;
  const create = t.mock.method(DemoPayment, "create", async (data) => {
    saved = new DemoPayment(data);
    t.mock.method(saved, "save", async () => saved);
    return saved;
  });
  const provider = t.mock.method(gateway, "createOrder", async (data) => ({ id: "order_test123", amount: data.amount, currency: data.currency }));
  const response = await post("/demo/create", buyer, { kind: "marketplace", orderId: order.id, amount: 1 });
  assert.equal(response.status, 201);
  assert.equal(response.body.mode, "test");
  assert.equal(response.body.amount, 12050);
  assert.equal(response.body.keyId, "rzp_test_ABC123");
  assert.equal(response.body.keySecret, undefined);
  assert.equal(create.mock.calls[0].arguments[0].amountPaise, 12050);
  assert.equal(provider.mock.calls[0].arguments[0].amount, 12050);
  assert.equal(saved.status, "ready");
  assert.equal(String(find.mock.calls[0].arguments[0].user), buyer.id);
  assert.equal((await post("/demo/create", other, { kind: "marketplace", orderId: order.id })).status, 404);
});

test("demo verification rejects bad signatures, uncaptured and mismatched payments", async (t) => {
  setup(t);
  const record = receipt({ order: testOrder()._id });
  t.mock.method(DemoPayment, "findOne", async (query) => String(query.payer) === buyer.id ? record : null);
  const fetch = t.mock.method(gateway, "fetchPayment", async () => ({ id: "pay_test123", order_id: record.gatewayOrderId, amount: record.amountPaise, currency: "INR", status: "authorized" }));
  const apply = t.mock.method(Order, "findOneAndUpdate", async () => ({}));
  const good = details(record);
  assert.equal((await post("/demo/verify", buyer, { ...good, razorpay_signature: "0".repeat(64) })).status, 400);
  assert.equal((await post("/demo/verify", other, good)).status, 404);
  assert.equal((await post("/demo/verify", buyer, good)).status, 409);
  fetch.mock.mockImplementation(async () => ({ id: "pay_test123", order_id: "order_other", amount: record.amountPaise, currency: "INR", status: "captured" }));
  assert.equal((await post("/demo/verify", buyer, good)).status, 409);
  fetch.mock.mockImplementation(async () => ({ id: "pay_test123", order_id: record.gatewayOrderId, amount: 1, currency: "INR", status: "captured" }));
  assert.equal((await post("/demo/verify", buyer, good)).status, 409);
  assert.equal(apply.mock.calls.length, 0);
});

test("captured test payment is recorded as demo only and retries are idempotent", async (t) => {
  setup(t);
  const order = testOrder();
  const record = receipt({ order: order._id });
  t.mock.method(DemoPayment, "findOne", async () => record);
  t.mock.method(gateway, "fetchPayment", async () => ({ id: "pay_test123", order_id: record.gatewayOrderId, amount: record.amountPaise, currency: "INR", status: "captured" }));
  const apply = t.mock.method(Order, "findOneAndUpdate", async () => order);
  const update = t.mock.method(DemoPayment, "updateOne", async () => ({}));
  assert.equal((await post("/demo/verify", buyer, details(record))).status, 200);
  assert.equal(apply.mock.calls[0].arguments[1].$set.status, "demo_paid");
  assert.equal(String(apply.mock.calls[0].arguments[0].user), buyer.id);
  assert.equal(update.mock.calls[0].arguments[1].$set.gatewayPaymentId, "pay_test123");
  record.status = "verified";
  record.gatewayPaymentId = "pay_test123";
  assert.equal((await post("/demo/verify", buyer, details(record))).status, 200);
  assert.equal(apply.mock.calls.length, 1);
});

test("company stage checkout is restricted to an active owned contract and its scheduled amount", async (t) => {
  setup(t);
  const contract = testContract();
  const stage = contract.paymentSchedule[0];
  const find = t.mock.method(Contract, "findOne", async (filter) => String(filter.company) === company.id ? contract : null);
  t.mock.method(DemoPayment, "findOne", async () => null);
  const create = t.mock.method(DemoPayment, "create", async (data) => { const item = new DemoPayment(data); t.mock.method(item, "save", async () => item); return item; });
  t.mock.method(gateway, "createOrder", async (data) => ({ id: "order_stage123", amount: data.amount, currency: "INR" }));
  const response = await post("/demo/create", company, { kind: "contract-stage", contractId: contract.id, stageId: stage.id, amount: 1 });
  assert.equal(response.status, 201);
  assert.equal(response.body.amount, 30000);
  assert.equal(create.mock.calls[0].arguments[0].targetKey, `stage:${contract.id}:${stage.id}`);
  assert.equal(String(find.mock.calls[0].arguments[0].company), company.id);
  contract.status = "approved";
  assert.equal((await post("/demo/create", company, { kind: "contract-stage", contractId: contract.id, stageId: stage.id })).status, 409);
});

test("stage verification writes only to the separate demo ledger", async (t) => {
  setup(t);
  const contract = testContract();
  const stage = contract.paymentSchedule[0];
  const record = receipt({ payer: company._id, kind: "contract-stage", contract: contract._id, stageId: stage._id, amountPaise: 30000 });
  t.mock.method(DemoPayment, "findOne", async () => record);
  t.mock.method(gateway, "fetchPayment", async () => ({ id: "pay_test123", order_id: record.gatewayOrderId, amount: 30000, currency: "INR", status: "captured" }));
  const updateContract = t.mock.method(Contract, "findOneAndUpdate", async () => contract);
  t.mock.method(DemoPayment, "updateOne", async () => ({}));
  assert.equal((await post("/demo/verify", company, details(record))).status, 200);
  const [filter, update] = updateContract.mock.calls[0].arguments;
  assert.equal(String(filter.company), company.id);
  assert.equal(update.$inc["demo.fundedPaise"], 30000);
  assert.equal(String(update.$push["demo.stages"].payment), record.id);
  assert.equal(update.$set, undefined);
});

test("final checkout requires ready crop and all demo stages", async (t) => {
  setup(t);
  const contract = testContract();
  t.mock.method(Contract, "findOne", async () => contract);
  t.mock.method(DemoPayment, "findOne", async () => null);
  const create = t.mock.method(DemoPayment, "create", async (data) => { const item = new DemoPayment(data); t.mock.method(item, "save", async () => item); return item; });
  t.mock.method(gateway, "createOrder", async (data) => ({ id: "order_final123", amount: data.amount, currency: "INR" }));
  const body = { kind: "contract-final", contractId: contract.id };
  assert.equal((await post("/demo/create", company, body)).status, 409);
  contract.demo.fundedPaise = 50000;
  contract.demo.stages.push(...contract.paymentSchedule.map((stage) => ({ stageId: stage._id, amountPaise: stage.amount * 100 })));
  contract.readyForSale = false;
  assert.equal((await post("/demo/create", company, body)).status, 409);
  contract.readyForSale = true;
  const response = await post("/demo/create", company, body);
  assert.equal(response.status, 201);
  assert.equal(response.body.amount, 50000);
  assert.equal(create.mock.calls[0].arguments[0].kind, "contract-final");
});

test("unique indexes protect demo target and gateway identifiers", () => {
  const indexes = DemoPayment.schema.indexes();
  for (const key of ["targetKey", "gatewayOrderId", "gatewayPaymentId"]) assert.ok(indexes.some(([fields, options]) => fields[key] === 1 && options.unique));
});

test("final verification records only a test settlement, not a completed real contract", async (t) => {
  setup(t);
  const contract = testContract();
  contract.demo.fundedPaise = 50000;
  contract.demo.stages.push(...contract.paymentSchedule.map((stage) => ({ stageId: stage._id, amountPaise: stage.amount * 100 })));
  const record = receipt({ payer: company._id, kind: "contract-final", contract: contract._id, amountPaise: 50000 });
  t.mock.method(DemoPayment, "findOne", async () => record);
  t.mock.method(gateway, "fetchPayment", async () => ({ id: "pay_test123", order_id: record.gatewayOrderId, amount: 50000, currency: "INR", status: "captured" }));
  t.mock.method(Contract, "findOne", async () => contract);
  const apply = t.mock.method(Contract, "findOneAndUpdate", async () => contract);
  t.mock.method(DemoPayment, "updateOne", async () => ({}));
  assert.equal((await post("/demo/verify", company, details(record))).status, 200);
  const [filter, update] = apply.mock.calls[0].arguments;
  assert.equal(filter.readyForSale, true);
  assert.equal(update.$set["demo.final"].amountPaise, 50000);
  assert.equal(update.$set.status, undefined);
});

test("an existing checkout is reused and its amount cannot be changed", async (t) => {
  setup(t);
  const order = testOrder();
  t.mock.method(Order, "findOne", async () => order);
  const record = receipt({ order: order._id, targetKey: `order:${order.id}` });
  t.mock.method(DemoPayment, "findOne", async () => record);
  t.mock.method(gateway, "listOrderPayments", async () => ({ items: [] }));
  const createGateway = t.mock.method(gateway, "createOrder", async () => { throw new Error("must not call provider"); });
  assert.equal((await post("/demo/create", buyer, { kind: "marketplace", orderId: order.id })).status, 200);
  order.totalAmount = 999;
  assert.equal((await post("/demo/create", buyer, { kind: "marketplace", orderId: order.id })).status, 409);
  assert.equal(createGateway.mock.calls.length, 0);
});


test("a captured test payment can be reconciled after the browser loses its callback", async (t) => {
  setup(t);
  const order = testOrder();
  t.mock.method(Order, "findOne", async () => order);
  const record = receipt({ order: order._id, targetKey: `order:${order.id}` });
  t.mock.method(DemoPayment, "findOne", async () => record);
  t.mock.method(gateway, "listOrderPayments", async () => ({ items: [{ id: "pay_test123", order_id: record.gatewayOrderId, amount: 12050, currency: "INR", status: "captured" }] }));
  const apply = t.mock.method(Order, "findOneAndUpdate", async () => order);
  t.mock.method(DemoPayment, "updateOne", async () => ({ matchedCount: 1 }));
  const response = await post("/demo/create", buyer, { kind: "marketplace", orderId: order.id });
  assert.equal(response.status, 200);
  assert.equal(response.body.reconciled, true);
  assert.equal(apply.mock.calls[0].arguments[1].$set.status, "demo_paid");
});

test("expired holds block new test checkout, but captured payments remain reconcilable", async (t) => {
  setup(t);
  const order = testOrder();
  order.reservationExpiresAt = new Date(Date.now() - 1000);
  t.mock.method(Order, "findOne", async () => order);
  const lookup = t.mock.method(DemoPayment, "findOne", async () => null);
  const createGateway = t.mock.method(gateway, "createOrder", async () => { throw new Error("must not create a checkout"); });
  const expired = await post("/demo/create", buyer, { kind: "marketplace", orderId: order.id });
  assert.equal(expired.status, 409);
  assert.match(expired.body.message, /expired/);
  assert.equal(createGateway.mock.calls.length, 0);
  const record = receipt({ order: order._id, targetKey: `order:${order.id}` });
  lookup.mock.mockImplementation(async () => record);
  t.mock.method(gateway, "listOrderPayments", async () => ({ items: [{ id: "pay_test123", order_id: record.gatewayOrderId, amount: record.amountPaise, currency: "INR", status: "captured" }] }));
  t.mock.method(Order, "findOneAndUpdate", async () => order);
  t.mock.method(DemoPayment, "updateOne", async () => ({ matchedCount: 1 }));
  const reconciled = await post("/demo/create", buyer, { kind: "marketplace", orderId: order.id });
  assert.equal(reconciled.status, 200);
  assert.equal(reconciled.body.reconciled, true);
});

test("uncertain checkout recovery reuses the exact provider receipt without creating a second order", async (t) => {
  setup(t);
  const order = testOrder();
  const pending = receipt({ order: order._id, targetKey: `order:${order.id}`, gatewayOrderId: undefined, status: "failed", updatedAt: new Date(Date.now() - 180000) });
  const ready = receipt({ _id: pending._id, order: order._id, targetKey: pending.targetKey });
  t.mock.method(DemoPayment, "findOne", async () => pending);
  t.mock.method(Order, "findOne", async () => order);
  const find = t.mock.method(gateway, "findOrdersByReceipt", async (receiptId) => ({ items: [{ id: ready.gatewayOrderId, receipt: receiptId, amount: ready.amountPaise, currency: "INR" }] }));
  t.mock.method(DemoPayment, "findOneAndUpdate", async () => ready);
  t.mock.method(gateway, "listOrderPayments", async () => ({ items: [] }));
  const create = t.mock.method(gateway, "createOrder", async () => { throw new Error("must not create another"); });
  const result = await post("/demo/create", buyer, { kind: "marketplace", orderId: order.id });
  assert.equal(result.status, 200);
  assert.equal(result.body.gatewayOrderId, ready.gatewayOrderId);
  assert.equal(find.mock.calls[0].arguments[0], `demo_${pending.id}`);
  assert.equal(create.mock.calls.length, 0);
});

test("ambiguous checkout results fail closed and recent creation is not raced", async (t) => {
  setup(t);
  const order = testOrder();
  const record = receipt({ order: order._id, targetKey: `order:${order.id}`, gatewayOrderId: undefined, status: "creating", updatedAt: new Date() });
  t.mock.method(DemoPayment, "findOne", async () => record);
  const lookup = t.mock.method(gateway, "findOrdersByReceipt", async () => ({ items: [] }));
  const create = t.mock.method(gateway, "createOrder", async () => { throw new Error("must not create another"); });
  assert.equal((await post("/demo/create", buyer, { kind: "marketplace", orderId: order.id })).status, 409);
  assert.equal(lookup.mock.calls.length, 0);
  record.updatedAt = new Date(Date.now() - 180000);
  const result = await post("/demo/create", buyer, { kind: "marketplace", orderId: order.id });
  assert.equal(result.status, 409);
  assert.match(result.body.message, /manual review/);
  assert.equal(create.mock.calls.length, 0);
  lookup.mock.mockImplementation(async () => ({ items: [{ id: "wrong", receipt: `demo_${record.id}`, currency: "INR", amount: 1 }] }));
  assert.equal((await post("/demo/create", buyer, { kind: "marketplace", orderId: order.id })).status, 409);
});

test("already applied or verified payment is recoverable without a second checkout", async (t) => {
  setup(t);
  const order = testOrder();
  order.status = "demo_paid";
  const record = receipt({ order: order._id, targetKey: `order:${order.id}` });
  const find = t.mock.method(DemoPayment, "findOne", async () => record);
  t.mock.method(gateway, "listOrderPayments", async () => ({ items: [{ id: "pay_test123", order_id: record.gatewayOrderId, amount: record.amountPaise, currency: "INR", status: "captured" }] }));
  t.mock.method(Order, "findOneAndUpdate", async () => null);
  t.mock.method(Order, "findOne", async () => order);
  t.mock.method(DemoPayment, "updateOne", async () => ({ matchedCount: 1 }));
  const result = await post("/demo/create", buyer, { kind: "marketplace", orderId: order.id });
  assert.equal(result.status, 200);
  assert.equal(result.body.reconciled, true);
  record.status = "verified";
  assert.equal((await post("/demo/create", buyer, { kind: "marketplace", orderId: order.id })).body.reconciled, true);
  record.payer = other._id;
  assert.equal((await post("/demo/create", buyer, { kind: "marketplace", orderId: order.id })).status, 404);
  assert.ok(find.mock.calls.length >= 3);
});

test("a lost gateway create response is not retried as a new provider order", async (t) => {
  setup(t);
  const order = testOrder();
  t.mock.method(Order, "findOne", async () => order);
  let record = null;
  t.mock.method(DemoPayment, "findOne", async () => record);
  t.mock.method(DemoPayment, "create", async (data) => {
    record = new DemoPayment({ ...data, createdAt: new Date(), updatedAt: new Date() });
    t.mock.method(record, "save", async () => record);
    return record;
  });
  const create = t.mock.method(gateway, "createOrder", async () => { throw new Error("connection lost"); });
  const check = t.mock.method(gateway, "findOrdersByReceipt", async () => ({ items: [] }));
  const initial = await post("/demo/create", buyer, { kind: "marketplace", orderId: order.id });
  assert.equal(initial.status, 502);
  assert.equal(record.status, "failed");
  const retry = await post("/demo/create", buyer, { kind: "marketplace", orderId: order.id });
  assert.equal(retry.status, 409);
  assert.equal(create.mock.calls.length, 1);
  assert.equal(check.mock.calls.length, 0);
});


test("legacy zero-value stages do not block final demo checkout", async (t) => {
  setup(t);
  const contract = testContract();
  contract.paymentSchedule.push({ stage: "harvest", amount: 0 });
  contract.demo.fundedPaise = 50000;
  contract.demo.stages.push(...contract.paymentSchedule.filter((stage) => stage.amount > 0).map((stage) => ({ stageId: stage._id, amountPaise: stage.amount * 100 })));
  t.mock.method(Contract, "findOne", async () => contract);
  t.mock.method(DemoPayment, "findOne", async () => null);
  t.mock.method(DemoPayment, "create", async (data) => { const item = new DemoPayment(data); t.mock.method(item, "save", async () => item); return item; });
  t.mock.method(gateway, "createOrder", async (data) => ({ id: "order_finalzero", amount: data.amount, currency: "INR" }));
  const response = await post("/demo/create", company, { kind: "contract-final", contractId: contract.id });
  assert.equal(response.status, 201);
  assert.equal(response.body.amount, 50000);
});


test("legacy zero-value stages do not block verified final demo payment", async (t) => {
  setup(t);
  const contract = testContract();
  contract.paymentSchedule.push({ stage: "harvest", amount: 0 });
  contract.demo.fundedPaise = 50000;
  contract.demo.stages.push(...contract.paymentSchedule.filter((stage) => stage.amount > 0).map((stage) => ({ stageId: stage._id, amountPaise: stage.amount * 100 })));
  const record = receipt({ payer: company._id, kind: "contract-final", contract: contract._id, amountPaise: 50000 });
  t.mock.method(DemoPayment, "findOne", async () => record);
  t.mock.method(gateway, "fetchPayment", async () => ({ id: "pay_test123", order_id: record.gatewayOrderId, amount: 50000, currency: "INR", status: "captured" }));
  t.mock.method(Contract, "findOne", async () => contract);
  const apply = t.mock.method(Contract, "findOneAndUpdate", async () => contract);
  t.mock.method(DemoPayment, "updateOne", async () => ({}));
  assert.equal((await post("/demo/verify", company, details(record))).status, 200);
  assert.equal(apply.mock.calls[0].arguments[1].$set["demo.final"].amountPaise, 50000);
});
