const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const REQUIRED_ALWAYS = ["MONGO_URI", "JWT_SECRET"];
const REQUIRED_IN_PRODUCTION = ["RAZORPAY_KEY_ID", "RAZORPAY_SECRET"];

const NODE_ENV = process.env.NODE_ENV || "development";
const isProduction = NODE_ENV === "production";
const isTest = NODE_ENV === "test";

/**
 * Fail fast on missing configuration.
 *
 * Without this, a missing MONGO_URI surfaces as `mongoose.connect(undefined)`
 * and a missing JWT_SECRET throws only when the first user tries to log in —
 * both of which are very hard to diagnose from the outside.
 */
function assertEnv() {
  const missing = REQUIRED_ALWAYS.filter((key) => !process.env[key]);

  if (isProduction) {
    missing.push(...REQUIRED_IN_PRODUCTION.filter((key) => !process.env[key]));
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}.\n` +
        `Copy server/.env.example to server/.env and fill them in.`
    );
  }

  if (isProduction && process.env.JWT_SECRET.length < 32) {
    throw new Error(
      "JWT_SECRET must be at least 32 characters in production. " +
        'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"'
    );
  }

  if (isProduction && process.env.JWT_SECRET === "supersecretkey") {
    throw new Error(
      "JWT_SECRET is set to a known-public placeholder value. Rotate it before deploying."
    );
  }
}

const parseOrigins = (value) => {
  if (!value) return ["http://localhost:5173", "http://127.0.0.1:5173"];
  return value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
};

const env = {
  NODE_ENV,
  isProduction,
  isTest,
  PORT: Number(process.env.PORT) || 5000,
  MONGO_URI: process.env.MONGO_URI,
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "7d",
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
  RAZORPAY_SECRET: process.env.RAZORPAY_SECRET,
  CLIENT_ORIGINS: parseOrigins(process.env.CLIENT_ORIGINS),
};

module.exports = { env, assertEnv };
