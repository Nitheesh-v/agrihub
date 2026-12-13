const express = require("express");
const router = express.Router();
const { protect, authorizeRoles } = require("../middleware/authMiddleware");
const { createOrder, getOrders, getFarmerRequests } = require("../controllers/orderController");

router.get("/farmer/requests", protect, authorizeRoles("farmer"), getFarmerRequests);
router.use(protect, authorizeRoles("buyer"));
router.post("/", createOrder);
router.get("/my", getOrders);
module.exports = router;
