const express = require("express");
const router = express.Router();

const {
  createOrder,
  getOrders,
  getOrder,
  getReceivedOrders,
} = require("../controllers/orderController");

const { protect, protectRole } = require("../middleware/authMiddleware");

// 🛒 Buyer
router.post("/", protectRole("buyer", "company"), createOrder);
router.get("/my", protectRole("buyer", "company"), getOrders);
router.get("/received", protectRole("farmer"), getReceivedOrders);
router.get("/:id", protect, getOrder);

module.exports = router;
