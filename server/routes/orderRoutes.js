const express = require("express");
const router = express.Router();
const { protect, authorizeRoles } = require("../middleware/authMiddleware");
const { createOrder, getOrders } = require("../controllers/orderController");

router.use(protect, authorizeRoles("buyer"));
router.post("/", createOrder);
router.get("/my", getOrders);
module.exports = router;
