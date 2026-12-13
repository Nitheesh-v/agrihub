const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");
const Crop = require("../models/Crop");

process.env.JWT_SECRET = "crop-route-test-secret";
const farmer = new User({ name: "Farmer", role: "farmer", isVerified: true });
const buyer = new User({ name: "Buyer", role: "buyer", isVerified: true });
const token = (user) => `Bearer ${jwt.sign({ id: user._id }, process.env.JWT_SECRET)}`;
const app = express(); app.use(express.json()); app.use("/api/crops", require("../routes/cropRoutes"));

test("only a verified farmer can edit or remove their own marketplace listing", async (t) => {
  t.mock.method(User, "findById", (id) => ({ select: async () => [farmer, buyer].find((user) => String(user._id) === String(id)) || null }));
  const update = t.mock.method(Crop, "findOneAndUpdate", async () => null);
  const remove = t.mock.method(Crop, "findOneAndDelete", async () => null);
  t.mock.method(Crop, "exists", async () => null);
  const id = new mongoose.Types.ObjectId().toString();
  const listing = { name: "Rice", location: "Salem", price: 20, quantity: 5, farmer: buyer.id, reservations: [] };
  assert.equal((await request(app).put(`/api/crops/${id}`).send(listing)).status, 401);
  assert.equal((await request(app).put(`/api/crops/${id}`).set("Authorization", token(buyer)).send(listing)).status, 403);
  assert.equal((await request(app).delete(`/api/crops/${id}`).set("Authorization", token(buyer))).status, 403);
  assert.equal((await request(app).put(`/api/crops/${id}`).set("Authorization", token(farmer)).send(listing)).status, 404);
  assert.equal(String(update.mock.calls[0].arguments[0].farmer), farmer.id);
  assert.equal(update.mock.calls[0].arguments[1].$set.farmer, undefined);
  assert.equal((await request(app).delete(`/api/crops/${id}`).set("Authorization", token(farmer))).status, 404);
  assert.equal(String(remove.mock.calls[0].arguments[0].farmer), farmer.id);
});
