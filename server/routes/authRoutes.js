const express = require("express");
const { rateLimit } = require("express-rate-limit");
const router = express.Router();
const { register, login, submitVerification, verifyUser, getAllUsers } = require("../controllers/authController");
const { authenticate, protect, authorizeRoles } = require("../middleware/authMiddleware");

// Limits are per server instance; production deployments should use a shared store.
const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false, message: { message: "Too many login attempts. Please try again later." } });
const registerLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false, message: { message: "Too many registration attempts. Please try again later." } });

router.post("/register", registerLimit, register);
router.post("/login", loginLimit, login);
router.post("/verify", authenticate, submitVerification);
router.put("/verify-user", protect, authorizeRoles("admin"), verifyUser);
router.get("/users", protect, authorizeRoles("admin"), getAllUsers);

module.exports = router;
