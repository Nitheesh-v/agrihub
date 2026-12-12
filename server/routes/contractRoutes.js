const express = require("express");
const router = express.Router();
const controller = require("../controllers/contractController");
const { protect, authorizeRoles } = require("../middleware/authMiddleware");
const { contractAccess } = require("../middleware/contractAccess");

router.use(protect);

// Company contracts and public opportunities for verified farmers.
router.post("/", authorizeRoles("company"), controller.createContract);
router.get("/", authorizeRoles("farmer"), controller.getContracts);
router.get("/company", authorizeRoles("company"), controller.getCompanyContracts);
router.get("/farmer", authorizeRoles("farmer"), controller.getFarmerContracts);
router.post("/apply/:id", authorizeRoles("farmer"), contractAccess("application", "params"), controller.applyContract);
router.put("/company/details", authorizeRoles("company"), controller.updateCompanyDetails);

// Only the owning company can approve applicants or initiate contract payments.
const owner = [authorizeRoles("company"), contractAccess("owner")];
router.put("/approve", owner, controller.approveFarmer);
// Payment paths are paused until verified payments can be reconciled safely.
const paymentsPaused = (_req, res) => res.status(503).json({
  message: "Contract payments are temporarily unavailable while payment security is being upgraded.",
});
for (const path of ["/complete", "/pay-advance", "/verify-payment", "/pay-installment", "/installment-order", "/verify-installment", "/stage/create", "/stage/verify", "/stage/pay", "/final/pay", "/final/create", "/final/verify"]) {
  router.post(path, owner, paymentsPaused);
}

// Agreement access is limited to its company and approved farmer.
router.post("/sign", authorizeRoles("company", "farmer"), contractAccess("party"), controller.signAgreement);
router.get("/agreement/:id", authorizeRoles("company", "farmer"), contractAccess("party", "params"), controller.downloadAgreement);
router.post("/ready", authorizeRoles("farmer"), contractAccess("farmer"), controller.markReadyForSale);

module.exports = router;
