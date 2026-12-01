/**
 * Unit tests — no database, no network.
 *
 * `npm test` runs these and passes on any machine, including offline CI.
 * The integration suite (test/integration) additionally needs a MongoDB and
 * is executed by `npm run test:integration`.
 */
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "unit-test-secret-long-enough-for-signing";
process.env.RAZORPAY_SECRET = "unit-test-razorpay-secret";
process.env.MONGO_URI = "mongodb://127.0.0.1:27017/agrihub-unit";
process.env.CLIENT_ORIGINS = "http://localhost:5173";

/* ------------------------------------------------------------------ *
 * Razorpay signature verification
 * ------------------------------------------------------------------ */

describe("razorpayService.verifySignature", () => {
  const razorpay = require("../../services/razorpayService");

  const sign = (orderId, paymentId) =>
    crypto
      .createHmac("sha256", process.env.RAZORPAY_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

  test("accepts a correct signature", () => {
    const signature = sign("order_123", "pay_456");
    assert.equal(
      razorpay.verifySignature({
        razorpayOrderId: "order_123",
        razorpayPaymentId: "pay_456",
        signature,
      }),
      true
    );
  });

  test("rejects a forged signature", () => {
    assert.equal(
      razorpay.verifySignature({
        razorpayOrderId: "order_123",
        razorpayPaymentId: "pay_456",
        signature: "deadbeef",
      }),
      false
    );
  });

  test("rejects a signature for a different order", () => {
    const signature = sign("order_OTHER", "pay_456");
    assert.equal(
      razorpay.verifySignature({
        razorpayOrderId: "order_123",
        razorpayPaymentId: "pay_456",
        signature,
      }),
      false
    );
  });

  test("rejects missing fields without throwing", () => {
    assert.equal(razorpay.verifySignature({}), false);
    assert.equal(
      razorpay.verifySignature({ razorpayOrderId: "o", razorpayPaymentId: "p" }),
      false
    );
  });
});

/* ------------------------------------------------------------------ *
 * Money conversion
 * ------------------------------------------------------------------ */

describe("razorpayService.toPaise", () => {
  const razorpay = require("../../services/razorpayService");

  test("converts rupees to paise", () => {
    assert.equal(razorpay.toPaise(100), 10000);
    assert.equal(razorpay.toPaise(1), 100);
    assert.equal(razorpay.toPaise(0.5), 50);
  });

  test("avoids floating point drift", () => {
    // 19.99 * 100 is 1998.9999999999998 in IEEE 754.
    assert.equal(razorpay.toPaise(19.99), 1999);
    assert.equal(razorpay.toPaise(1234.56), 123456);
  });
});

/* ------------------------------------------------------------------ *
 * Token handling
 * ------------------------------------------------------------------ */

describe("tokens", () => {
  const jwt = require("jsonwebtoken");
  const { signAccessToken, verifyAccessToken } = require("../../utils/tokens");

  test("round-trips a signed token", () => {
    const token = signAccessToken({ _id: "abc123", role: "farmer" });
    const decoded = verifyAccessToken(token);

    assert.equal(decoded.id, "abc123");
    assert.equal(decoded.role, "farmer");
  });

  test("rejects a token signed with a different secret", () => {
    const forged = jwt.sign({ id: "abc123", role: "admin" }, "some-other-secret");
    assert.throws(() => verifyAccessToken(forged), /Invalid token/);
  });

  test("rejects a tampered payload", () => {
    const token = signAccessToken({ _id: "abc123", role: "farmer" });
    const [header, , signature] = token.split(".");
    const payload = Buffer.from(JSON.stringify({ id: "abc123", role: "admin" })).toString("base64url");

    assert.throws(() => verifyAccessToken(`${header}.${payload}.${signature}`), /Invalid token/);
  });

  test("reports expiry distinctly from tampering", () => {
    const expired = jwt.sign({ id: "abc123", role: "farmer" }, process.env.JWT_SECRET, {
      expiresIn: "-1s",
    });

    assert.throws(() => verifyAccessToken(expired), /Session expired/);
  });
});

/* ------------------------------------------------------------------ *
 * Input validation
 * ------------------------------------------------------------------ */

describe("validate", () => {
  const v = require("../../utils/validate");

  test("requireString trims and rejects empty values", () => {
    assert.equal(v.requireString("  hello  ", "Name"), "hello");
    assert.throws(() => v.requireString("   ", "Name"), /Name is required/);
    assert.throws(() => v.requireString(undefined, "Name"), /Name is required/);
  });

  test("requireString enforces max length", () => {
    assert.throws(() => v.requireString("x".repeat(300), "Name", { max: 10 }), /at most 10/);
  });

  test("requireNumber rejects NaN, Infinity and out-of-range", () => {
    assert.equal(v.requireNumber("42", "Qty"), 42);
    assert.throws(() => v.requireNumber("abc", "Qty"), /must be a number/);
    assert.throws(() => v.requireNumber(Infinity, "Qty"), /must be a number/);
    assert.throws(() => v.requireNumber(-5, "Qty", { min: 0 }), /at least 0/);
  });

  test("requireEmail normalises case and rejects malformed addresses", () => {
    assert.equal(v.requireEmail("  User@Example.COM "), "user@example.com");
    assert.throws(() => v.requireEmail("nope"), /valid email/);
    assert.throws(() => v.requireEmail("a@b"), /valid email/);
  });

  test("requireEnum rejects values outside the allowlist", () => {
    assert.equal(v.requireEnum("farmer", ["farmer", "buyer"], "Role"), "farmer");
    assert.throws(
      () => v.requireEnum("admin", ["farmer", "buyer"], "Role"),
      /Role must be one of: farmer, buyer/
    );
  });

  test("pick copies only whitelisted keys", () => {
    const source = { a: 1, b: 2, __proto__x: 3, role: "admin" };
    assert.deepEqual(v.pick(source, ["a", "b"]), { a: 1, b: 2 });
  });
});

describe("AppError", () => {
  const AppError = require("../../utils/AppError");

  test("carries status codes and is marked operational", () => {
    const err = AppError.notFound("nope");
    assert.equal(err.statusCode, 404);
    assert.equal(err.isOperational, true);
    assert.ok(err instanceof Error);
  });
});
