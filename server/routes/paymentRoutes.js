const express = require("express");
const router = express.Router();

const {
  createOrderPayment,
  verifyOrderPayment,
  getPaymentConfig,
} = require("../controllers/paymentController");

const { protectRole } = require("../middleware/authMiddleware");

// Public: tells the SPA whether payments are configured and which key to use.
// Only the public key id is returned — never the secret.
router.get("/config", getPaymentConfig);

// 🛒 Buyer purchases
router.post("/create", protectRole("buyer", "company"), createOrderPayment);
router.post("/verify", protectRole("buyer", "company"), verifyOrderPayment);

module.exports = router;
