const express = require("express");
const router = express.Router();

const {
  createContract,
  getOpenContracts,
  getContract,
  applyContract,
  getCompanyContracts,
  approveFarmer,
  rejectApplicant,
  cancelContract,
  getFarmerContracts,
  signAgreement,
  markReadyForSale,
  createStageOrder,
  verifyStagePayment,
  createFinalOrder,
  verifyFinalPayment,
  recordManualPayment,
  updateCompanyDetails,
  downloadAgreement,
} = require("../controllers/contractController");

const { protect, protectRole } = require("../middleware/authMiddleware");

// 👨‍🌾 Farmer board
router.get("/", protectRole("farmer"), getOpenContracts);
router.post("/apply/:id", protectRole("farmer"), applyContract);
router.get("/farmer", protectRole("farmer"), getFarmerContracts);
router.post("/ready", protectRole("farmer"), markReadyForSale);

// 🏢 Company
router.post("/", protectRole("company"), createContract);
router.get("/company", protectRole("company"), getCompanyContracts);
router.put("/company/details", protectRole("company"), updateCompanyDetails);
router.put("/approve", protectRole("company"), approveFarmer);
router.put("/reject", protectRole("company"), rejectApplicant);
router.post("/:id/cancel", protectRole("company"), cancelContract);

// 💰 Contract payments — amounts always derive from the contract, never the body
router.post("/stage/order", protectRole("company"), createStageOrder);
router.post("/stage/verify", protectRole("company"), verifyStagePayment);
router.post("/final/order", protectRole("company"), createFinalOrder);
router.post("/final/verify", protectRole("company"), verifyFinalPayment);
router.post("/manual-payment", protectRole("company"), recordManualPayment);

// 📜 Agreement (both parties)
router.post("/sign", protect, signAgreement);
router.get("/agreement/:id", protect, downloadAgreement);

// Single contract last so it can't shadow the literal paths above
router.get("/:id", protect, getContract);

module.exports = router;
