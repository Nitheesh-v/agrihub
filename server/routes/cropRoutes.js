const express = require("express");
const router = express.Router();

const {
  createCrop,
  getCrops,
  getMyCrops,
  updateCrop,
  deleteCrop,
} = require("../controllers/cropController");

const { protectRole } = require("../middleware/authMiddleware");

// 🌍 Public marketplace
router.get("/", getCrops);

// 👨‍🌾 Farmer listings (verified farmers only)
router.get("/my", protectRole("farmer"), getMyCrops);
router.post("/", protectRole("farmer"), createCrop);
router.patch("/:id", protectRole("farmer"), updateCrop);
router.delete("/:id", protectRole("farmer"), deleteCrop);

module.exports = router;
