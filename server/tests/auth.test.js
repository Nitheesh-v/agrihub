const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const User = require("../models/User");

process.env.JWT_SECRET = "test-secret-not-for-production";
const tokenFor = (user) => jwt.sign({ id: user._id }, process.env.JWT_SECRET);
const query = (value) => ({ select: async () => value });
const appForTest = () => {
  // Each app gets fresh rate-limit counters.
  delete require.cache[require.resolve("../routes/authRoutes")];
  const app = express();
  app.use(express.json());
  app.use("/api/auth", require("../routes/authRoutes"));
  return app;
};

test("public registration rejects admin roles and invalid input", async () => {
  const app = appForTest();
  const fields = { name: "Test", email: "test@example.com", password: "password123" };
  for (const data of [{ ...fields, role: "admin" }, { ...fields, role: { $ne: "admin" } }, { ...fields, password: "short" }, { ...fields, email: { $ne: null } }]) {
    const response = await request(app).post("/api/auth/register").send(data);
    assert.equal(response.status, 400);
  }
});

test("registration normalizes email, hashes the password, and never returns the hash", async (t) => {
  const app = appForTest();
  t.mock.method(User, "findOne", async () => null);
  let created;
  t.mock.method(User, "create", async (data) => { created = data; return new User(data); });
  const response = await request(app).post("/api/auth/register").send({ name: "  Farmer  ", email: " Farmer@Example.COM ", password: "password123", role: "farmer" });
  assert.equal(response.status, 201);
  assert.equal(created.email, "farmer@example.com");
  assert.equal(created.name, "Farmer");
  assert.ok(await bcrypt.compare("password123", created.password));
  assert.equal(response.body.user.password, undefined);
});

test("registration catches existing accounts and duplicate-key races", async (t) => {
  const app = appForTest();
  const find = t.mock.method(User, "findOne", async () => ({ email: "farmer@example.com" }));
  const data = { name: "Farmer", email: "FARMER@example.com", password: "password123" };
  assert.equal((await request(app).post("/api/auth/register").send(data)).status, 409);
  assert.ok(find.mock.calls[0].arguments[0].email.test("farmer@example.com"));
  find.mock.mockImplementation(async () => null);
  t.mock.method(User, "create", async () => { const err = new Error("duplicate"); err.code = 11000; throw err; });
  assert.equal((await request(app).post("/api/auth/register").send(data)).status, 409);
});

test("login returns safe details and gives the same error for wrong credentials", async (t) => {
  const app = appForTest();
  const user = new User({ name: "Farmer", email: "farmer@example.com", password: await bcrypt.hash("password123", 4), role: "farmer" });
  const find = t.mock.method(User, "findOne", () => query(user));
  const success = await request(app).post("/api/auth/login").send({ email: "FARMER@example.com", password: "password123" });
  assert.equal(success.status, 200);
  assert.ok(success.body.token);
  assert.equal(success.body.user.password, undefined);
  const badPassword = await request(app).post("/api/auth/login").send({ email: user.email, password: "wrong" });
  find.mock.mockImplementation(() => query(null));
  const missingUser = await request(app).post("/api/auth/login").send({ email: user.email, password: "wrong" });
  assert.equal(badPassword.status, 401);
  assert.deepEqual(badPassword.body, missingUser.body);
});

test("only admins can review accounts, and users cannot bypass verification", async (t) => {
  const app = appForTest();
  const farmer = new User({ name: "Farmer", email: "farmer@example.com", password: "hash", role: "farmer", isVerified: false });
  t.mock.method(User, "findById", () => query(farmer));
  const token = tokenFor(farmer);
  assert.equal((await request(app).get("/api/auth/users").set("Authorization", `Bearer ${token}`)).status, 403);
  assert.equal((await request(app).put("/api/auth/verify-user").set("Authorization", `Bearer ${token}`).send({ userId: farmer._id, status: "verified" })).status, 403);
  assert.equal((await request(app).get("/api/auth/users").set("Authorization", "Bearer invalid")).status, 401);
});

test("verification only accepts web links and resets approval on resubmission", async (t) => {
  const app = appForTest();
  const farmer = new User({ name: "Farmer", email: "farmer@example.com", password: "hash", role: "farmer", isVerified: true });
  t.mock.method(User, "findById", () => Object.assign(Promise.resolve(farmer), { select: async () => farmer }));
  t.mock.method(farmer, "save", async () => farmer);
  const token = tokenFor(farmer);
  const submit = (documentUrl) => request(app).post("/api/auth/verify").set("Authorization", `Bearer ${token}`).send({ documentUrl });
  assert.equal((await submit("javascript:alert(1)")).status, 400);
  assert.equal((await submit("https://example.com/test-document")).status, 200);
  assert.equal(farmer.verification.status, "pending");
  assert.equal(farmer.isVerified, false);
});

test("admin review validates the decision and requires a submitted document", async (t) => {
  const app = appForTest();
  const admin = new User({ name: "Admin", email: "admin@example.com", password: "hash", role: "admin" });
  const farmer = new User({ name: "Farmer", email: "farmer@example.com", password: "hash", role: "farmer" });
  t.mock.method(User, "findById", (id) => String(id) === String(admin._id) ? query(admin) : Promise.resolve(farmer));
  t.mock.method(farmer, "save", async () => farmer);
  const review = (status) => request(app).put("/api/auth/verify-user").set("Authorization", `Bearer ${tokenFor(admin)}`).send({ userId: farmer._id, status });
  assert.equal((await review("pending")).status, 400);
  assert.equal((await review("verified")).status, 400);
  farmer.verification.documentUrl = "https://example.com/document";
  assert.equal((await review("verified")).status, 200);
  assert.equal(farmer.isVerified, true);
  assert.equal((await review("rejected")).status, 200);
  assert.equal(farmer.isVerified, false);
});

test("repeated login attempts are rate limited", async () => {
  const app = appForTest();
  let response;
  for (let i = 0; i < 11; i++) response = await request(app).post("/api/auth/login").send({});
  assert.equal(response.status, 429);
});
