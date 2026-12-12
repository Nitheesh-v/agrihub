const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Contract = require("../models/Contract");

process.env.JWT_SECRET = "test-secret-not-for-production";

const user = (role, name) => new User({ name, email: `${name}@example.com`, password: "hash", role, isVerified: true, verification: { status: "verified" } });
const token = (account) => `Bearer ${jwt.sign({ id: account._id }, process.env.JWT_SECRET)}`;
const app = express();
app.use(express.json());
app.use("/api/contracts", require("../routes/contractRoutes"));

const setup = (t) => {
  const owner = user("company", "owner");
  const otherCompany = user("company", "other-company");
  const farmer = user("farmer", "farmer");
  const pending = user("farmer", "pending");
  const outsider = user("farmer", "outsider");
  const buyer = user("buyer", "buyer");
  const users = [owner, otherCompany, farmer, pending, outsider, buyer];
  const contract = new Contract({
    company: owner._id, cropName: "Rice", location: "Coimbatore", status: "approved",
    applicants: [{ farmer: farmer._id, status: "approved" }, { farmer: pending._id, status: "rejected" }],
    agreement: { text: "Agreement terms", farmerSigned: false, companySigned: false },
    paymentHistory: [{ type: "stage", amount: 100 }],
  });
  t.mock.method(User, "findById", (id) => {
    const account = users.find((u) => String(u._id) === String(id));
    return Object.assign(Promise.resolve(account || null), { select: async () => account || null });
  });
  t.mock.method(Contract, "findById", async (id) => String(id) === String(contract._id) ? contract : null);
  return { owner, otherCompany, farmer, pending, outsider, buyer, contract };
};

test("every company contract action denies another company before reaching its controller", async (t) => {
  const { otherCompany, contract } = setup(t);
  const paths = ["/approve", "/complete", "/pay-advance", "/verify-payment", "/pay-installment", "/installment-order", "/verify-installment", "/stage/create", "/stage/verify", "/stage/pay", "/final/pay", "/final/create", "/final/verify"];
  for (const path of paths) {
    const result = path === "/approve"
      ? await request(app).put(`/api/contracts${path}`).set("Authorization", token(otherCompany)).send({ contractId: contract.id })
      : await request(app).post(`/api/contracts${path}`).set("Authorization", token(otherCompany)).send({ contractId: contract.id });
    assert.equal(result.status, 404, path);
  }
});

test("only the owning company and approved farmer can access agreement actions", async (t) => {
  const { otherCompany, pending, outsider, buyer, contract } = setup(t);
  for (const account of [otherCompany, pending, outsider, buyer]) {
    const get = await request(app).get(`/api/contracts/agreement/${contract.id}`).set("Authorization", token(account));
    const sign = await request(app).post("/api/contracts/sign").set("Authorization", token(account)).send({ contractId: contract.id });
    assert.ok([403, 404].includes(get.status));
    assert.ok([403, 404].includes(sign.status));
  }
  assert.equal((await request(app).post("/api/contracts/ready").set("Authorization", token(pending)).send({ contractId: contract.id })).status, 404);
  assert.equal((await request(app).post("/api/contracts/ready").set("Authorization", token(otherCompany)).send({ contractId: contract.id })).status, 403);
  assert.equal((await request(app).post("/api/contracts/sign").set("Authorization", token(outsider)).send({ contractId: "bad" })).status, 400);
});

test("an owner can approve only a pending application on an open owned contract", async (t) => {
  const { owner, farmer, contract } = setup(t);
  const update = t.mock.method(Contract, "findOneAndUpdate", async () => contract);
  const response = await request(app).put("/api/contracts/approve").set("Authorization", token(owner)).send({ contractId: contract.id, farmerId: farmer.id });
  assert.equal(response.status, 200);
  const [filter, changes, options] = update.mock.calls[0].arguments;
  assert.equal(filter.status, "open");
  assert.equal(String(filter.company), owner.id);
  assert.equal(filter.applicants.$elemMatch.status, "pending");
  assert.equal(changes.$set.status, "approved");
  assert.match(changes.$set.agreement.text, /owner/);
  assert.match(changes.$set.agreement.text, /farmer/);
  assert.equal(options.arrayFilters.length, 2);
  update.mock.mockImplementation(async () => null);
  assert.equal((await request(app).put("/api/contracts/approve").set("Authorization", token(owner)).send({ contractId: contract.id, farmerId: farmer.id })).status, 409);
});

test("applications are accepted only once while the contract remains open", async (t) => {
  const { outsider, contract } = setup(t);
  const update = t.mock.method(Contract, "findOneAndUpdate", async () => contract);
  const apply = () => request(app).post(`/api/contracts/apply/${contract.id}`).set("Authorization", token(outsider));
  assert.equal((await apply()).status, 200);
  const [filter] = update.mock.calls[0].arguments;
  assert.equal(filter.status, "open");
  assert.equal(String(filter["applicants.farmer"].$ne), outsider.id);
  update.mock.mockImplementation(async () => null);
  assert.equal((await apply()).status, 409);
});

test("both authorized parties can sign and activation requires both signatures", async (t) => {
  const { owner, farmer, contract } = setup(t);
  const sign = t.mock.method(Contract, "findOneAndUpdate", async () => contract);
  const activate = t.mock.method(Contract, "updateOne", async () => ({}));
  for (const account of [owner, farmer]) {
    const result = await request(app).post("/api/contracts/sign").set("Authorization", token(account)).send({ contractId: contract.id });
    assert.equal(result.status, 200);
  }
  assert.equal(sign.mock.calls[0].arguments[1].$set["agreement.companySigned"], true);
  assert.equal(sign.mock.calls[1].arguments[1].$set["agreement.farmerSigned"], true);
  assert.equal(activate.mock.calls[1].arguments[0]["agreement.companySigned"], true);
  assert.equal(activate.mock.calls[1].arguments[0]["agreement.farmerSigned"], true);
  sign.mock.mockImplementation(async () => null);
  assert.equal((await request(app).post("/api/contracts/sign").set("Authorization", token(owner)).send({ contractId: contract.id })).status, 409);
});

test("only approved farmers can mark a signed, active contract ready", async (t) => {
  const { farmer, contract } = setup(t);
  const save = t.mock.method(contract, "save", async () => contract);
  const ready = () => request(app).post("/api/contracts/ready").set("Authorization", token(farmer)).send({ contractId: contract.id });
  assert.equal((await ready()).status, 409);
  contract.status = "active";
  contract.agreement.isSigned = true;
  assert.equal((await ready()).status, 200);
  assert.equal(contract.readyForSale, true);
  assert.equal(save.mock.calls.length, 1);
});

test("farmer lists hide other applicants and private agreement details", async (t) => {
  const { farmer, pending, outsider, contract } = setup(t);
  t.mock.method(Contract, "find", () => ({ populate: async () => [contract] }));
  for (const account of [farmer, pending, outsider]) {
    const response = await request(app).get("/api/contracts").set("Authorization", token(account));
    assert.equal(response.status, 200);
    const result = response.body[0];
    assert.equal(result.applicants.length, account === outsider ? 0 : 1);
    if (account === farmer) assert.equal(result.agreement.text, "Agreement terms");
    else {
      assert.equal(result.agreement, undefined);
      assert.equal(result.paymentHistory, undefined);
    }
  }
  const mine = await request(app).get("/api/contracts/farmer").set("Authorization", token(pending));
  assert.equal(mine.body[0].applicants.length, 1);
  assert.equal(mine.body[0].applicants[0].status, "rejected");
  assert.equal(mine.body[0].agreement, undefined);
  assert.equal(mine.body[0].demo, undefined);
});

test("the owning company and approved farmer can download the PDF", async (t) => {
  const { owner, farmer, contract } = setup(t);
  t.mock.method(contract, "populate", async () => contract);
  for (const account of [owner, farmer]) {
    const response = await request(app).get(`/api/contracts/agreement/${contract.id}`).set("Authorization", token(account));
    assert.equal(response.status, 200);
    assert.match(response.headers["content-type"], /application\/pdf/);
  }
});

test("even contract owners cannot mark or initiate payment while reconciliation is paused", async (t) => {
  const { owner, contract } = setup(t);
  const paths = ["complete", "pay-advance", "verify-payment", "pay-installment", "installment-order", "verify-installment", "stage/create", "stage/verify", "stage/pay", "final/pay", "final/create", "final/verify"];
  for (const path of paths) {
    const response = await request(app).post(`/api/contracts/${path}`).set("Authorization", token(owner)).send({ contractId: contract.id });
    assert.equal(response.status, 503, path);
  }
});
