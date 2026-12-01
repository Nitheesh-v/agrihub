#!/usr/bin/env node
/**
 * Create (or promote) an admin account.
 *
 * Admins cannot be created through the public API — see PUBLIC_ROLES in
 * authController. This script is the only supported path.
 *
 * Usage:
 *   npm run seed:admin -- --email admin@example.com --name "Admin" --password "S3curePass!"
 *
 * If --password is omitted, a strong one is generated and printed once.
 */
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");

require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const { assertEnv } = require("../config/env");

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i !== -1 ? args[i + 1] : undefined;
};

const main = async () => {
  assertEnv();

  const { connectDB, disconnectDB } = require("../config/db");
  const User = require("../models/User");

  const email = (flag("email") || "").toLowerCase().trim();
  const name = flag("name") || "Administrator";
  let password = flag("password");

  if (!email) {
    console.error("Error: --email is required");
    process.exit(1);
  }

  if (!password) {
    password = crypto.randomBytes(12).toString("base64url");
    console.log("\nNo --password given; generated one:");
    console.log(`  ${password}`);
    console.log("Save this now — it will not be shown again.\n");
  }

  if (password.length < 8) {
    console.error("Error: password must be at least 8 characters");
    process.exit(1);
  }

  await connectDB();

  const hashed = await bcrypt.hash(password, 12);
  const existing = await User.findOne({ email }).select("+password");

  if (existing) {
    existing.role = "admin";
    existing.isVerified = true;
    existing.verification = { status: "verified", reviewedAt: new Date() };
    existing.password = hashed;
    await existing.save();
    console.log(`Promoted existing account ${email} to admin and reset its password.`);
  } else {
    await User.create({
      name,
      email,
      password: hashed,
      role: "admin",
      isVerified: true,
      verification: { status: "verified", reviewedAt: new Date() },
    });
    console.log(`Created admin account ${email}.`);
  }

  await disconnectDB();
};

main().catch((err) => {
  console.error("Failed:", err.message);
  process.exit(1);
});
