const express = require("express");
const router = express.Router();

const {
  register,
  login,
  me,
  submitVerification,
  updateProfile,
} = require("../controllers/authController");

const { protect } = require("../middleware/authMiddleware");

// Public
router.post("/register", register);
router.post("/login", login);

// Authenticated — deliberately NOT gated on verification, because submitting
// verification documents and reading your own profile is what an unverified
// user needs to be able to do.
router.get("/me", protect, me);
router.patch("/me", protect, updateProfile);
router.post("/verify", protect, submitVerification);

module.exports = router;
