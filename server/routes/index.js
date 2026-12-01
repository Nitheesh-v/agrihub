const express = require("express");
const rateLimit = require("express-rate-limit");

const authRoutes = require("./authRoutes");
const cropRoutes = require("./cropRoutes");
const orderRoutes = require("./orderRoutes");
const contractRoutes = require("./contractRoutes");
const paymentRoutes = require("./paymentRoutes");
const adminRoutes = require("./adminRoutes");

const router = express.Router();

/**
 * Authentication is the most attractive brute-force target in the app.
 * 20 attempts per 15 minutes per IP is generous for humans and useless for
 * credential stuffing.
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many attempts. Please try again in 15 minutes." },
});

/** Payment endpoints are expensive and failure-prone; keep them modest. */
const paymentLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many payment requests. Please slow down." },
});

router.get("/health", (req, res) => {
  const mongoose = require("mongoose");
  const states = ["disconnected", "connected", "connecting", "disconnecting"];
  const dbState = states[mongoose.connection.readyState] || "unknown";

  res.json({
    success: true,
    status: dbState === "connected" ? "ok" : "degraded",
    database: dbState,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

router.use("/auth", authLimiter, authRoutes);
router.use("/crops", cropRoutes);
router.use("/orders", orderRoutes);
router.use("/contracts", contractRoutes);
router.use("/payment", paymentLimiter, paymentRoutes);
router.use("/admin", adminRoutes);

module.exports = router;
