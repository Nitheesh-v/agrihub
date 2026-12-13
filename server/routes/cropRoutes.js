const express = require("express");
const router = express.Router();

const {
  createCrop,
  getCrops,
  getMyCrops,
  updateCrop,
  deleteCrop,
} = require("../controllers/cropController");

const { protect, authorizeRoles } = require("../middleware/authMiddleware");

// 👨‍🌾 Add crop
router.post("/", protect, authorizeRoles("farmer"), createCrop);

// 🌍 Public marketplace
router.get("/", getCrops);

// 👨‍🌾 My crops
router.get("/my", protect, authorizeRoles("farmer"), getMyCrops);

router.put("/:id", protect, authorizeRoles("farmer"), updateCrop);
router.delete("/:id", protect, authorizeRoles("farmer"), deleteCrop);

module.exports = router;