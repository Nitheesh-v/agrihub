const express = require("express");
const router = express.Router();
const { protect, authorizeRoles } = require("../middleware/authMiddleware");
const { getDemoStatus, createDemoOrder, verifyDemoPayment } = require("../controllers/demoPaymentController");

router.use(protect);
router.get("/demo-status", getDemoStatus);
router.post("/demo/create", authorizeRoles("buyer", "company"), createDemoOrder);
router.post("/demo/verify", authorizeRoles("buyer", "company"), verifyDemoPayment);

// Legacy payment routes cannot safely bind verification to an order.
const legacyPaused = (_req, res) => res.status(410).json({ message: "Use the test-only demo checkout." });
router.post("/create", legacyPaused);
router.post("/verify", legacyPaused);
module.exports = router;
