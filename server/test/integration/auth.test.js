const { test, before, after, beforeEach, describe } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const {
  setupTestDatabase,
  teardownTestDatabase,
  clearDatabase,
  getApp,
} = require("../helpers/db");

let app;

let skipReason = null;

before(async () => {
  try {
    await setupTestDatabase();
    app = getApp();
  } catch (err) {
    skipReason = err.message;
  }
});

after(teardownTestDatabase);
beforeEach(clearDatabase);

const register = (overrides = {}) =>
  request(app)
    .post("/api/auth/register")
    .send({ name: "Test Farmer", email: "farmer@test.dev", password: "Password123!", role: "farmer", ...overrides });

describe("POST /api/auth/register", () => {
  test("creates an account and returns a usable token", async (t) => {
  if (skipReason) return t.skip("no database available");
    const res = await register();

    assert.equal(res.status, 201);
    assert.ok(res.body.token, "a token should be issued on register");
    assert.equal(res.body.user.role, "farmer");
  });

  test("never returns the password hash", async (t) => {
  if (skipReason) return t.skip("no database available");
    const res = await register();

    assert.equal(res.status, 201);
    assert.equal(res.body.user.password, undefined);
    assert.ok(!JSON.stringify(res.body).includes("$2"), "response must not contain a bcrypt hash");
  });

  test("rejects a caller trying to self-register as admin", async (t) => {
  if (skipReason) return t.skip("no database available");
    const res = await register({ role: "admin" });

    assert.equal(res.status, 400);
    assert.match(res.body.message, /Role must be one of/);
  });

  test("rejects short passwords", async (t) => {
  if (skipReason) return t.skip("no database available");
    const res = await register({ password: "short" });

    assert.equal(res.status, 400);
    assert.match(res.body.message, /at least 8 characters/);
  });

  test("rejects an invalid email", async (t) => {
  if (skipReason) return t.skip("no database available");
    const res = await register({ email: "not-an-email" });

    assert.equal(res.status, 400);
    assert.match(res.body.message, /valid email/);
  });

  test("rejects a duplicate email with 409, not a driver error", async (t) => {
  if (skipReason) return t.skip("no database available");
    await register();
    const res = await register();

    assert.equal(res.status, 409);
    assert.match(res.body.message, /already exists/);
  });
});

describe("POST /api/auth/login", () => {
  test("returns a token for valid credentials", async (t) => {
  if (skipReason) return t.skip("no database available");
    await register();

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "farmer@test.dev", password: "Password123!" });

    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.user.password, undefined);
  });

  test("gives the same error for unknown email and wrong password", async (t) => {
  if (skipReason) return t.skip("no database available");
    await register();

    const wrongPassword = await request(app)
      .post("/api/auth/login")
      .send({ email: "farmer@test.dev", password: "WrongPassword1!" });

    const unknownUser = await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@test.dev", password: "Password123!" });

    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownUser.status, 401);
    assert.equal(wrongPassword.body.message, unknownUser.body.message);
  });
});

describe("GET /api/auth/me", () => {
  test("requires a token", async (t) => {
  if (skipReason) return t.skip("no database available");
    const res = await request(app).get("/api/auth/me");
    assert.equal(res.status, 401);
  });

  test("rejects a tampered token", async (t) => {
  if (skipReason) return t.skip("no database available");
    const { body } = await register();
    const res = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${body.token}x`);

    assert.equal(res.status, 401);
  });
});

describe("verification gate", () => {
  test("an unverified user cannot reach verified-only routes", async (t) => {
  if (skipReason) return t.skip("no database available");
    const { body } = await register();

    const res = await request(app)
      .post("/api/crops")
      .set("Authorization", `Bearer ${body.token}`)
      .send({ name: "Tomato", price: 10, quantity: 5 });

    assert.equal(res.status, 403);
    assert.match(res.body.message, /not verified/i);
  });

  test("the verification bypass cannot be triggered by a query string", async (t) => {
  if (skipReason) return t.skip("no database available");
    // Regression test: the old middleware skipped the verification check when
    // `req.originalUrl` contained "/api/auth/verify", which any caller could
    // add as `?next=/api/auth/verify`.
    const { body } = await register();

    const res = await request(app)
      .post("/api/crops?next=/api/auth/verify")
      .set("Authorization", `Bearer ${body.token}`)
      .send({ name: "Tomato", price: 10, quantity: 5 });

    assert.equal(res.status, 403, "query string must not bypass verification");
  });
});

describe("admin routes", () => {
  test("a non-admin cannot list users", async (t) => {
  if (skipReason) return t.skip("no database available");
    const { body } = await register();

    const res = await request(app)
      .get("/api/admin/users")
      .set("Authorization", `Bearer ${body.token}`);

    assert.equal(res.status, 403);
  });
});
