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
router.post("/complete", owner, controller.completeContract);
router.post("/pay-advance", owner, controller.payAdvance);
router.post("/verify-payment", owner, controller.verifyPayment);
router.post("/pay-installment", owner, controller.payInstallment);
router.post("/installment-order", owner, controller.createInstallmentOrder);
router.post("/verify-installment", owner, controller.verifyInstallmentPayment);
router.post("/stage/create", owner, controller.createStagePaymentOrder);
router.post("/stage/verify", owner, controller.verifyStagePayment);
router.post("/stage/pay", owner, controller.payStage);
router.post("/final/pay", owner, controller.finalPayment);
router.post("/final/create", owner, controller.createFinalOrder);
router.post("/final/verify", owner, controller.verifyFinalPayment);

// Agreement access is limited to its company and approved farmer.
router.post("/sign", authorizeRoles("company", "farmer"), contractAccess("party"), controller.signAgreement);
router.get("/agreement/:id", authorizeRoles("company", "farmer"), contractAccess("party", "params"), controller.downloadAgreement);
router.post("/ready", authorizeRoles("farmer"), contractAccess("farmer"), controller.markReadyForSale);

module.exports = router;
