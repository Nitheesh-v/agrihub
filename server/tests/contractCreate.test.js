const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Contract = require("../models/Contract");
const generateAgreement = require("../utils/generateAgreement");
process.env.JWT_SECRET = "contract-create-test-secret";
const company = new User({ name: "Company", email: "company@example.com", role: "company", isVerified: true });
const farmer = new User({ name: "Farmer", role: "farmer", isVerified: true });
const token = (user) => `Bearer ${jwt.sign({ id: user._id }, process.env.JWT_SECRET)}`;
const app = express(); app.use(express.json()); app.use("/api/contracts", require("../routes/contractRoutes"));
const body = () => ({ cropName: " Rice ", quantity: 10, price: 20.5, location: " Salem ",
  paymentSchedule: [{ stage: "sowing", amount: 10 }, { stage: "growth", amount: 0 }, { stage: "harvest", amount: 20 }],
  riskSharing: { enabled: true, farmerPercentage: 40, companyPercentage: 60 }, insurance: { provider: "Insurer", coverageAmount: 500, status: "Active" } });
const setup = (t) => {
  t.mock.method(User, "findById", (id) => ({ select: async () => [company, farmer].find((u) => String(u._id) === String(id)) || null }));
  return t.mock.method(Contract, "create", async (data) => new Contract(data));
};
const post = (data, user = company) => request(app).post("/api/contracts").set("Authorization", token(user)).send(data);

test("creation saves validated risk, insurance and payable stages under authenticated owner", async (t) => {
  const create = setup(t);
  const result = await post({ ...body(), company: farmer.id, status: "active", payment: { totalAmount: 1 } });
  assert.equal(result.status, 201);
  const saved = create.mock.calls[0].arguments[0];
  assert.equal(String(saved.company), company.id);
  assert.equal(saved.status, "open");
  assert.equal(saved.payment.totalAmount, 205);
  assert.equal(saved.cropName, "Rice");
  assert.deepEqual(saved.paymentSchedule.map((s) => s.stage), ["sowing", "harvest"]);
  assert.equal(saved.riskSharing.farmerPercentage, 40);
  assert.equal(saved.insurance.status, "Declared, unverified");
  const terms = generateAgreement({ ...saved, company }, farmer);
  assert.match(terms, /Farmer 40% \| Company 60%/);
  assert.match(terms, /sowing: Rs. 10/);
  assert.doesNotMatch(terms, /Advance Paid:/);
});

test("creation rejects invalid quantities, prices, stages, risk and insurance", async (t) => {
  const create = setup(t);
  for (const changes of [
    { cropName: " " }, { quantity: -1 }, { quantity: 1.5 }, { price: 0 }, { price: 2.345 },
    { paymentSchedule: [{ stage: "sowing", amount: 206 }] },
    { paymentSchedule: [{ stage: "sowing", amount: 0.5 }] },
    { price: 1.05, quantity: 1, paymentSchedule: [{ stage: "sowing", amount: 1 }] },
    { paymentSchedule: [{ stage: "sowing", amount: 1 }, { stage: "sowing", amount: 1 }] },
    { paymentSchedule: [{ stage: "other", amount: 2 }] },
    { riskSharing: { enabled: true, farmerPercentage: 60, companyPercentage: 60 } },
    { insurance: { provider: "Insurer", coverageAmount: 0 } },
    { insurance: { provider: "", coverageAmount: 10 } },
  ]) assert.equal((await post({ ...body(), ...changes })).status, 400, JSON.stringify(changes));
  assert.equal(create.mock.calls.length, 0);
  assert.equal((await post(body(), farmer)).status, 403);
});
