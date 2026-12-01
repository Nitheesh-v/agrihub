#!/usr/bin/env node
/**
 * Seed the database with a usable demo dataset.
 *
 * Creates one account per role, a handful of marketplace listings, and one
 * contract with a payment schedule — enough to click through every screen.
 *
 * Usage: npm run seed
 * WARNING: destructive. It deletes existing demo accounts by email before
 * re-creating them; it never wipes collections wholesale.
 */
const path = require("path");
const bcrypt = require("bcryptjs");

require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const { assertEnv } = require("../config/env");

const DEMO_PASSWORD = "Password123!";

const DEMO_USERS = [
  { name: "Ravi Kumar", email: "farmer@agrihub.test", role: "farmer" },
  { name: "Priya Sharma", email: "buyer@agrihub.test", role: "buyer" },
  {
    name: "Greenfield Agro Ltd",
    email: "company@agrihub.test",
    role: "company",
    companyDetails: {
      companyName: "Greenfield Agro Ltd",
      city: "Coimbatore",
      state: "Tamil Nadu",
      pincode: "641001",
      address: "12 Anna Salai",
    },
  },
  { name: "Admin", email: "admin@agrihub.test", role: "admin" },
];

const CROPS = [
  { name: "Tomatoes", price: 32, quantity: 500, unit: "kg", location: "Coimbatore, TN", description: "Fresh country tomatoes, graded A." },
  { name: "Basmati Rice", price: 78, quantity: 1200, unit: "kg", location: "Thanjavur, TN", description: "Aged basmati, single-polish." },
  { name: "Onions", price: 26, quantity: 800, unit: "kg", location: "Dindigul, TN", description: "Small-shallot onions, sorted." },
  { name: "Bananas", price: 18, quantity: 300, unit: "dozen", location: "Erode, TN", description: "Nendran variety, farm-fresh." },
];

const main = async () => {
  assertEnv();

  const { connectDB, disconnectDB } = require("../config/db");
  const User = require("../models/User");
  const Crop = require("../models/Crop");
  const Contract = require("../models/Contract");

  await connectDB();

  const hashed = await bcrypt.hash(DEMO_PASSWORD, 12);
  const users = {};

  for (const spec of DEMO_USERS) {
    await User.deleteOne({ email: spec.email });
    users[spec.role] = await User.create({
      ...spec,
      password: hashed,
      isVerified: true,
      verification: { status: "verified", reviewedAt: new Date() },
    });
    console.log(`  ✓ ${spec.role.padEnd(8)} ${spec.email}`);
  }

  await Crop.deleteMany({ farmer: users.farmer._id });
  const crops = await Crop.insertMany(
    CROPS.map((crop) => ({ ...crop, farmer: users.farmer._id }))
  );
  console.log(`  ✓ ${crops.length} marketplace listings`);

  await Contract.deleteMany({ company: users.company._id });
  const quantity = 1000;
  const price = 45;
  const total = quantity * price;

  await Contract.create({
    company: users.company._id,
    title: "Kharif paddy — 1000kg",
    cropName: "Paddy",
    quantity,
    unit: "kg",
    price,
    location: "Thanjavur, TN",
    description: "Contract farming agreement for the Kharif season.",
    expectedHarvestDate: new Date(Date.now() + 90 * 24 * 3600 * 1000),
    status: "open",
    payment: { totalAmount: total, fundedAmount: 0, remainingAmount: total, finalPayable: total },
    paymentSchedule: [
      { stage: "sowing", amount: Math.round(total * 0.3), status: "pending" },
      { stage: "growth", amount: Math.round(total * 0.3), status: "pending" },
      { stage: "harvest", amount: Math.round(total * 0.2), status: "pending" },
    ],
    riskSharing: { enabled: true, farmerPercentage: 30, companyPercentage: 70 },
    insurance: { provider: "IFFCO-Tokio", coverageAmount: 50000, status: "active" },
  });
  console.log("  ✓ 1 example contract");

  console.log(`\nSeeded. Every demo account uses the password: ${DEMO_PASSWORD}\n`);

  await disconnectDB();
};

main().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});
