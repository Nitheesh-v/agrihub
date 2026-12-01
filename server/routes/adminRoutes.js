const express = require("express");
const router = express.Router();

const { verifyUser, getAllUsers } = require("../controllers/authController");
const { getAllContracts } = require("../controllers/contractController");
const { protect, authorizeRoles } = require("../middleware/authMiddleware");

// Every admin route requires a valid token AND the admin role.
router.use(protect, authorizeRoles("admin"));

router.get("/users", getAllUsers);
router.put("/users/verify", verifyUser);
router.get("/contracts", getAllContracts);

module.exports = router;
