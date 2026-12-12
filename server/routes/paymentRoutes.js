const express = require("express");
const router = express.Router();
const { protect, authorizeRoles } = require("../middleware/authMiddleware");

// 1. Authenticate the buyer. 2. No payment is created or recorded. 3. Explain the pause.
const paymentsPaused = (_req, res) => res.status(503).json({
  message: "Online payments are temporarily unavailable while payment security is being upgraded.",
});
router.use(protect, authorizeRoles("buyer"));
router.post("/create", paymentsPaused);
router.post("/verify", paymentsPaused);
module.exports = router;
