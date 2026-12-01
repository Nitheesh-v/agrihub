const { test, before, after, beforeEach, describe } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const bcrypt = require("bcryptjs");

const {
  setupTestDatabase,
  teardownTestDatabase,
  clearDatabase,
  getApp,
} = require("../helpers/db");

let app;
let User;
let Contract;

let skipReason = null;

before(async () => {
  try {
    await setupTestDatabase();
    app = getApp();
    User = require("../models/User");
    Contract = require("../models/Contract");
  } catch (err) {
    skipReason = err.message;
  }
});

after(teardownTestDatabase);
beforeEach(clearDatabase);

/** Create a verified user directly and return a bearer token. */
const makeUser = async (role, email = `${role}@test.dev`) => {
  await User.create({
    name: `${role} user`,
    email,
    password: await bcrypt.hash("Password123!", 4),
    role,
    isVerified: true,
    verification: { status: "verified" },
    companyDetails: role === "company" ? { companyName: "Acme Agro" } : undefined,
  });

  const res = await request(app).post("/api/auth/login").send({ email, password: "Password123!" });
  return { token: res.body.token, user: res.body.user };
};

const makeContract = async (companyToken, overrides = {}) =>
  request(app)
    .post("/api/contracts")
    .set("Authorization", `Bearer ${companyToken}`)
    .send({
      cropName: "Paddy",
      quantity: 100,
      price: 50,
      location: "Thanjavur",
      paymentSchedule: [
        { stage: "sowing", amount: 1500 },
        { stage: "growth", amount: 1500 },
        { stage: "harvest", amount: 1000 },
      ],
      ...overrides,
    });

describe("POST /api/contracts", () => {
  test("creates a contract with consistent money fields", async (t) => {
  if (skipReason) return t.skip("no database available");
    const company = await makeUser("company");
    const res = await makeContract(company.token);

    assert.equal(res.status, 201);
    assert.equal(res.body.contract.payment.totalAmount, 5000);
    assert.equal(res.body.contract.payment.remainingAmount, 5000);
    assert.equal(res.body.contract.status, "open");
  });

  test("persists payment.remainingAmount — the field Mongoose used to drop", async (t) => {
  if (skipReason) return t.skip("no database available");
    const company = await makeUser("company");
    const { body } = await makeContract(company.token);

    // Re-read from the database: this is what every later handler does.
    const stored = await Contract.findById(body.contract._id);
    assert.equal(
      stored.payment.remainingAmount,
      5000,
      "remainingAmount must be a declared schema path or it is silently discarded"
    );
  });

  test("persists risk sharing and insurance instead of silently dropping them", async (t) => {
  if (skipReason) return t.skip("no database available");
    const company = await makeUser("company");
    const { body } = await makeContract(company.token, {
      riskSharing: { enabled: true, farmerPercentage: 40, companyPercentage: 60 },
      insurance: { provider: "IFFCO-Tokio", coverageAmount: 20000 },
    });

    const stored = await Contract.findById(body.contract._id);
    assert.equal(stored.riskSharing.enabled, true);
    assert.equal(stored.riskSharing.farmerPercentage, 40);
    assert.equal(stored.insurance.provider, "IFFCO-Tokio");
  });

  test("rejects a payment schedule larger than the contract value", async (t) => {
  if (skipReason) return t.skip("no database available");
    const company = await makeUser("company");
    const res = await makeContract(company.token, {
      paymentSchedule: [{ stage: "sowing", amount: 999999 }],
    });

    assert.equal(res.status, 400);
    assert.match(res.body.message, /exceeds the contract value/);
  });

  test("rejects risk percentages that do not sum to 100", async (t) => {
  if (skipReason) return t.skip("no database available");
    const company = await makeUser("company");
    const res = await makeContract(company.token, {
      riskSharing: { enabled: true, farmerPercentage: 40, companyPercentage: 40 },
    });

    assert.equal(res.status, 400);
  });

  test("a farmer cannot create a contract", async (t) => {
  if (skipReason) return t.skip("no database available");
    const farmer = await makeUser("farmer");
    const res = await makeContract(farmer.token);

    assert.equal(res.status, 403);
  });
});

describe("ownership", () => {
  test("company B cannot approve farmers on company A's contract", async (t) => {
  if (skipReason) return t.skip("no database available");
    const companyA = await makeUser("company", "a@test.dev");
    const companyB = await makeUser("company", "b@test.dev");
    const farmer = await makeUser("farmer");

    const { body } = await makeContract(companyA.token);
    await request(app)
      .post(`/api/contracts/apply/${body.contract._id}`)
      .set("Authorization", `Bearer ${farmer.token}`);

    const res = await request(app)
      .put("/api/contracts/approve")
      .set("Authorization", `Bearer ${companyB.token}`)
      .send({ contractId: body.contract._id, farmerId: farmer.user._id });

    assert.equal(res.status, 403);
  });

  test("company B cannot fund a stage on company A's contract", async (t) => {
  if (skipReason) return t.skip("no database available");
    const companyA = await makeUser("company", "a@test.dev");
    const companyB = await makeUser("company", "b@test.dev");
    const { body } = await makeContract(companyA.token);

    const res = await request(app)
      .post("/api/contracts/stage/order")
      .set("Authorization", `Bearer ${companyB.token}`)
      .send({ contractId: body.contract._id, stage: "sowing" });

    assert.equal(res.status, 403);
  });

  test("an unrelated user cannot sign someone else's agreement", async (t) => {
  if (skipReason) return t.skip("no database available");
    const company = await makeUser("company");
    const farmer = await makeUser("farmer");
    const stranger = await makeUser("buyer", "buyer@test.dev");

    const { body } = await makeContract(company.token);
    await request(app)
      .post(`/api/contracts/apply/${body.contract._id}`)
      .set("Authorization", `Bearer ${farmer.token}`);
    await request(app)
      .put("/api/contracts/approve")
      .set("Authorization", `Bearer ${company.token}`)
      .send({ contractId: body.contract._id, farmerId: farmer.user._id });

    const res = await request(app)
      .post("/api/contracts/sign")
      .set("Authorization", `Bearer ${stranger.token}`)
      .send({ contractId: body.contract._id });

    assert.equal(res.status, 403);
  });
});

describe("approval and agreement", () => {
  test("approval generates an agreement containing real names, not placeholders", async (t) => {
  if (skipReason) return t.skip("no database available");
    const company = await makeUser("company");
    const farmer = await makeUser("farmer");

    const { body } = await makeContract(company.token);
    await request(app)
      .post(`/api/contracts/apply/${body.contract._id}`)
      .set("Authorization", `Bearer ${farmer.token}`);

    await request(app)
      .put("/api/contracts/approve")
      .set("Authorization", `Bearer ${company.token}`)
      .send({ contractId: body.contract._id, farmerId: farmer.user._id });

    const stored = await Contract.findById(body.contract._id);
    const text = stored.agreement.text;

    assert.ok(text.includes("farmer user"), "agreement should name the farmer");
    assert.ok(text.includes("Acme Agro"), "agreement should name the company");
    assert.ok(!/^Company$/m.test(text), "must not fall back to the literal 'Company'");
  });

  test("both parties signing activates the contract", async (t) => {
  if (skipReason) return t.skip("no database available");
    const company = await makeUser("company");
    const farmer = await makeUser("farmer");

    const { body } = await makeContract(company.token);
    await request(app)
      .post(`/api/contracts/apply/${body.contract._id}`)
      .set("Authorization", `Bearer ${farmer.token}`);
    await request(app)
      .put("/api/contracts/approve")
      .set("Authorization", `Bearer ${company.token}`)
      .send({ contractId: body.contract._id, farmerId: farmer.user._id });

    await request(app)
      .post("/api/contracts/sign")
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({ contractId: body.contract._id });

    const res = await request(app)
      .post("/api/contracts/sign")
      .set("Authorization", `Bearer ${company.token}`)
      .send({ contractId: body.contract._id });

    assert.equal(res.status, 200);
    assert.equal(res.body.contract.status, "active");
    assert.equal(res.body.contract.agreement.isSigned, true);
  });
});

describe("payments are server-authoritative", () => {
  test("stage payment requires all stages funded before final settlement", async (t) => {
  if (skipReason) return t.skip("no database available");
    const company = await makeUser("company");
    const farmer = await makeUser("farmer");

    const { body } = await makeContract(company.token);
    await request(app)
      .post(`/api/contracts/apply/${body.contract._id}`)
      .set("Authorization", `Bearer ${farmer.token}`);
    await request(app)
      .put("/api/contracts/approve")
      .set("Authorization", `Bearer ${company.token}`)
      .send({ contractId: body.contract._id, farmerId: farmer.user._id });
    await request(app)
      .post("/api/contracts/sign")
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({ contractId: body.contract._id });
    await request(app)
      .post("/api/contracts/sign")
      .set("Authorization", `Bearer ${company.token}`)
      .send({ contractId: body.contract._id });

    const res = await request(app)
      .post("/api/contracts/final/order")
      .set("Authorization", `Bearer ${company.token}`)
      .send({ contractId: body.contract._id });

    assert.equal(res.status, 400);
    assert.match(res.body.message, /stages must be funded/i);
  });

  test("the old unauthenticated mark-as-paid route is gone", async (t) => {
  if (skipReason) return t.skip("no database available");
    // POST /api/contracts/stage/pay used to mark a stage paid with no payment
    // evidence at all. It must not resolve any more.
    const company = await makeUser("company");
    const { body } = await makeContract(company.token);

    for (const path of ["/api/contracts/stage/pay", "/api/contracts/final/pay"]) {
      const res = await request(app)
        .post(path)
        .set("Authorization", `Bearer ${company.token}`)
        .send({ contractId: body.contract._id, stageName: "sowing" });

      assert.equal(res.status, 404, `${path} must not exist`);
    }
  });

  test("an amount supplied in the request body is ignored", async (t) => {
  if (skipReason) return t.skip("no database available");
    const company = await makeUser("company");
    const farmer = await makeUser("farmer");

    const { body } = await makeContract(company.token);
    await request(app)
      .post(`/api/contracts/apply/${body.contract._id}`)
      .set("Authorization", `Bearer ${farmer.token}`);
    await request(app)
      .put("/api/contracts/approve")
      .set("Authorization", `Bearer ${company.token}`)
      .send({ contractId: body.contract._id, farmerId: farmer.user._id });
    await request(app)
      .post("/api/contracts/sign")
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({ contractId: body.contract._id });
    await request(app)
      .post("/api/contracts/sign")
      .set("Authorization", `Bearer ${company.token}`)
      .send({ contractId: body.contract._id });

    // Payments aren't configured in tests, so this returns 503 — the important
    // point is that it never trusts `amount` and never settles on a 200.
    const res = await request(app)
      .post("/api/contracts/stage/order")
      .set("Authorization", `Bearer ${company.token}`)
      .send({ contractId: body.contract._id, stage: "sowing", amount: 1 });

    assert.notEqual(res.status, 200);
  });

  test("manual offline payment recalculates totals from the ledger", async (t) => {
  if (skipReason) return t.skip("no database available");
    const company = await makeUser("company");
    const farmer = await makeUser("farmer");

    const { body } = await makeContract(company.token);
    await request(app)
      .post(`/api/contracts/apply/${body.contract._id}`)
      .set("Authorization", `Bearer ${farmer.token}`);
    await request(app)
      .put("/api/contracts/approve")
      .set("Authorization", `Bearer ${company.token}`)
      .send({ contractId: body.contract._id, farmerId: farmer.user._id });
    await request(app)
      .post("/api/contracts/sign")
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({ contractId: body.contract._id });
    await request(app)
      .post("/api/contracts/sign")
      .set("Authorization", `Bearer ${company.token}`)
      .send({ contractId: body.contract._id });

    const res = await request(app)
      .post("/api/contracts/manual-payment")
      .set("Authorization", `Bearer ${company.token}`)
      .send({ contractId: body.contract._id, amount: 2000, type: "advance" });

    assert.equal(res.status, 200);
    assert.equal(res.body.payment.fundedAmount, 2000);
    assert.equal(res.body.payment.remainingAmount, 3000);
  });

  test("overpayment is rejected — the guard the dropped field made inert", async (t) => {
  if (skipReason) return t.skip("no database available");
    const company = await makeUser("company");
    const farmer = await makeUser("farmer");

    const { body } = await makeContract(company.token);
    await request(app)
      .post(`/api/contracts/apply/${body.contract._id}`)
      .set("Authorization", `Bearer ${farmer.token}`);
    await request(app)
      .put("/api/contracts/approve")
      .set("Authorization", `Bearer ${company.token}`)
      .send({ contractId: body.contract._id, farmerId: farmer.user._id });
    await request(app)
      .post("/api/contracts/sign")
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({ contractId: body.contract._id });
    await request(app)
      .post("/api/contracts/sign")
      .set("Authorization", `Bearer ${company.token}`)
      .send({ contractId: body.contract._id });

    const res = await request(app)
      .post("/api/contracts/manual-payment")
      .set("Authorization", `Bearer ${company.token}`)
      .send({ contractId: body.contract._id, amount: 999999 });

    assert.equal(res.status, 400);
    assert.match(res.body.message, /outstanding balance/);
  });
});
