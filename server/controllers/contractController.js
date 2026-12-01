const mongoose = require("mongoose");
const Contract = require("../models/Contract");
const Payment = require("../models/Payment");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const { asyncHandler } = require("../middleware/errorMiddleware");
const generateAgreement = require("../utils/generateAgreement");
const { streamAgreementPdf } = require("../utils/agreementPdf");
const razorpay = require("../services/razorpayService");
const {
  requireString,
  optionalString,
  requireNumber,
  requireEnum,
  optionalDate,
  pick,
} = require("../utils/validate");

const UNITS = ["kg", "quintal", "tonne", "piece", "dozen"];
const STAGES = ["sowing", "growth", "harvest"];

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

/**
 * Load a contract and assert the caller owns it.
 *
 * Centralising this closes the biggest class of bug in the old controller:
 * `approveFarmer`, `payInstallment`, `completeContract`, `createStagePaymentOrder`
 * and friends all accepted any `contractId` from any company, so company A
 * could drive company B's contracts to completion.
 */
const loadContract = async (contractId, { populate = true } = {}) => {
  if (!contractId || !mongoose.isValidObjectId(contractId)) {
    throw AppError.badRequest("A valid contract id is required");
  }

  let query = Contract.findById(contractId);
  if (populate) {
    query = query
      .populate("company", "name email companyDetails")
      .populate("applicants.farmer", "name email");
  }

  const contract = await query;
  if (!contract) throw AppError.notFound("Contract not found");

  return contract;
};

/** Load a contract and assert the caller is the company that owns it. */
const loadOwnedContract = async (contractId, userId, options) => {
  const contract = await loadContract(contractId, options);
  if (!contract.isOwnedBy(userId)) {
    throw AppError.forbidden("You do not have access to this contract");
  }
  return contract;
};

/** Load a contract and assert the caller is its approved farmer. */
const loadFarmerContract = async (contractId, userId, options) => {
  const contract = await loadContract(contractId, options);
  if (!contract.isApprovedFarmer(userId)) {
    throw AppError.forbidden("This contract is not assigned to you");
  }
  return contract;
};

/**
 * Settle a contract payment exactly once.
 *
 * Every money path funnels through here so the ledger cannot drift: the
 * payment row is marked paid, the history entry is appended, and the derived
 * totals are recomputed from the history rather than patched by hand.
 */
const settlePayment = async (contract, payment, { stage, type }) => {
  payment.status = "paid";
  payment.capturedAt = new Date();
  await payment.save();

  contract.paymentHistory.push({
    type,
    amount: payment.amount,
    payment: payment._id,
    razorpayPaymentId: payment.razorpayPaymentId,
    date: new Date(),
  });

  if (stage) {
    const entry = contract.paymentSchedule.find((s) => String(s.stage) === String(stage));
    if (entry) {
      entry.status = "paid";
      entry.paidAt = new Date();
      entry.payment = payment._id;
    }
  }

  contract.recalculatePayments();

  if (contract.allStagesPaid() && contract.payment.remainingAmount === 0) {
    contract.status = "completed";
    contract.completedAt = new Date();
  }

  await contract.save();
  return contract;
};

/**
 * Verify a Razorpay callback against a Payment row we created.
 *
 * Returns the Payment. Never reads an amount from the client.
 */
const verifyCallback = async ({ razorpayOrderId, razorpayPaymentId, razorpaySignature, contract, userId }) => {
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    throw AppError.badRequest("Incomplete payment callback");
  }

  const payment = await Payment.findOne({ razorpayOrderId });
  if (!payment) throw AppError.notFound("Unknown payment reference");

  if (String(payment.contract) !== String(contract._id)) {
    throw AppError.badRequest("This payment belongs to a different contract");
  }
  if (String(payment.payer) !== String(userId)) {
    throw AppError.forbidden("This payment belongs to another account");
  }
  if (payment.status === "paid") {
    throw AppError.conflict("This payment has already been settled");
  }

  const valid = razorpay.verifySignature({
    razorpayOrderId,
    razorpayPaymentId,
    signature: razorpaySignature,
  });

  if (!valid) {
    payment.status = "failed";
    payment.failureReason = "Signature mismatch";
    await payment.save();
    throw AppError.badRequest("Payment signature is invalid");
  }

  const remote = await razorpay.fetchPayment(razorpayPaymentId);
  if (!remote) throw new AppError(502, "Could not confirm the payment with Razorpay. Please retry.");

  if (Number(remote.amount) !== Number(payment.amountPaise)) {
    payment.status = "failed";
    payment.failureReason = `Amount mismatch: expected ${payment.amountPaise}, got ${remote.amount}`;
    await payment.save();
    throw AppError.badRequest("Paid amount does not match the amount due");
  }

  if (!["captured", "authorized"].includes(remote.status)) {
    throw AppError.badRequest(`Payment is ${remote.status}, not captured`);
  }

  payment.razorpayPaymentId = razorpayPaymentId;
  payment.razorpaySignature = razorpaySignature;
  return payment;
};

const requirePaymentsConfigured = () => {
  if (!razorpay.isConfigured()) {
    throw new AppError(503, "Payments are not configured on this server");
  }
};

/* ------------------------------------------------------------------ *
 * Company: create a contract
 * ------------------------------------------------------------------ */

exports.createContract = asyncHandler(async (req, res) => {
  const body = pick(req.body, [
    "title",
    "cropName",
    "quantity",
    "unit",
    "price",
    "location",
    "description",
    "startDate",
    "expectedHarvestDate",
    "paymentSchedule",
    "riskSharing",
    "insurance",
  ]);

  if (!Array.isArray(body.paymentSchedule) || body.paymentSchedule.length === 0) {
    throw AppError.badRequest("A payment schedule with at least one stage is required");
  }

  const quantity = requireNumber(body.quantity, "Quantity", { min: 0.01 });
  const price = requireNumber(body.price, "Price", { min: 0 });
  const cropValue = Math.round(price * quantity * 100) / 100;

  const schedule = body.paymentSchedule.map((entry) => {
    if (!entry || !STAGES.includes(String(entry.stage).toLowerCase())) {
      throw AppError.badRequest(`Payment stage must be one of: ${STAGES.join(", ")}`);
    }
    return {
      stage: String(entry.stage).toLowerCase(),
      amount: requireNumber(entry.amount, `Amount for ${entry.stage}`, { min: 0 }),
      status: "pending",
      dueDate: optionalDate(entry.dueDate, "Due date"),
    };
  });

  const scheduledTotal = schedule.reduce((sum, s) => sum + s.amount, 0);
  if (scheduledTotal > cropValue) {
    throw AppError.badRequest(
      `The payment schedule (${scheduledTotal}) exceeds the contract value (${cropValue})`
    );
  }

  const risk = body.riskSharing || {};
  const farmerPct = risk.enabled ? requireNumber(risk.farmerPercentage ?? 0, "Farmer risk %", { min: 0, max: 100 }) : 0;
  const companyPct = risk.enabled ? requireNumber(risk.companyPercentage ?? 0, "Company risk %", { min: 0, max: 100 }) : 0;

  if (risk.enabled && farmerPct + companyPct !== 100) {
    throw AppError.badRequest("Risk-sharing percentages must add up to 100");
  }

  const insurance = body.insurance || {};

  const contract = await Contract.create({
    company: req.user._id,
    title: optionalString(body.title, "Title", { max: 160 }),
    cropName: requireString(body.cropName, "Crop name", { max: 120 }),
    quantity,
    unit: requireEnum(body.unit || "kg", UNITS, "Unit"),
    price,
    location: requireString(body.location, "Location", { max: 160 }),
    description: optionalString(body.description, "Description", { max: 2000 }),
    startDate: optionalDate(body.startDate, "Start date"),
    expectedHarvestDate: optionalDate(body.expectedHarvestDate, "Harvest date"),

    payment: {
      totalAmount: cropValue,
      fundedAmount: 0,
      remainingAmount: cropValue,
      finalPayable: cropValue,
    },

    paymentSchedule: schedule,
    paymentHistory: [],
    applicants: [],
    status: "open",

    riskSharing: { enabled: Boolean(risk.enabled), farmerPercentage: farmerPct, companyPercentage: companyPct },

    insurance: insurance.provider
      ? {
          provider: optionalString(insurance.provider, "Insurance provider", { max: 160 }),
          coverageAmount: insurance.coverageAmount
            ? requireNumber(insurance.coverageAmount, "Coverage amount", { min: 0 })
            : undefined,
          status: "active",
        }
      : { status: "none" },
  });

  res.status(201).json({ success: true, contract });
});

/* ------------------------------------------------------------------ *
 * Farmer: browse and apply
 * ------------------------------------------------------------------ */

exports.getOpenContracts = asyncHandler(async (req, res) => {
  const { search } = req.query;

  const query = { status: "open" };
  if (search) {
    const re = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    query.$or = [{ cropName: re }, { location: re }];
  }

  const contracts = await Contract.find(query)
    .populate("company", "name companyDetails")
    .populate("applicants.farmer", "name")
    .sort({ createdAt: -1 })
    .limit(200);

  res.json({ success: true, count: contracts.length, contracts });
});

exports.applyContract = asyncHandler(async (req, res) => {
  const contract = await loadContract(req.params.id);

  if (contract.status !== "open") {
    throw AppError.badRequest("This contract is no longer accepting applications");
  }

  const already = contract.applicants.find(
    (a) => String(a.farmer?._id || a.farmer) === String(req.user._id)
  );

  if (already) throw AppError.conflict("You have already applied to this contract");

  contract.applicants.push({
    farmer: req.user._id,
    status: "pending",
    note: optionalString(req.body.note, "Note", { max: 400 }),
  });

  await contract.save();

  res.json({ success: true, message: "Application submitted" });
});

/* ------------------------------------------------------------------ *
 * Company: review applications
 * ------------------------------------------------------------------ */

exports.getCompanyContracts = asyncHandler(async (req, res) => {
  const contracts = await Contract.find({ company: req.user._id })
    .populate("company", "name email companyDetails")
    .populate("applicants.farmer", "name email")
    .sort({ createdAt: -1 });

  res.json({ success: true, count: contracts.length, contracts });
});

exports.approveFarmer = asyncHandler(async (req, res) => {
  const { contractId, farmerId } = req.body;

  if (!farmerId) throw AppError.badRequest("farmerId is required");

  const contract = await loadOwnedContract(contractId, req.user._id);

  const applicant = contract.applicants.find(
    (a) => String(a.farmer?._id || a.farmer) === String(farmerId)
  );

  if (!applicant) throw AppError.notFound("That farmer has not applied to this contract");
  if (applicant.status === "approved") throw AppError.conflict("That farmer is already approved");

  applicant.status = "approved";
  applicant.reviewedAt = new Date();

  // A contract is awarded to exactly one farmer.
  contract.applicants.forEach((a) => {
    if (String(a.farmer?._id || a.farmer) !== String(farmerId)) {
      a.status = "rejected";
      a.reviewedAt = new Date();
    }
  });

  contract.status = "approved";

  // Generate the agreement against the *populated* farmer and company, so the
  // stored text contains real names instead of the literal "Farmer"/"Company".
  const farmerDoc = await User.findById(farmerId);
  const companyDoc = await User.findById(req.user._id);

  contract.agreement = {
    text: generateAgreement({ ...contract.toObject(), company: companyDoc }, farmerDoc),
    version: (contract.agreement?.version || 0) + 1,
    isSigned: false,
    farmerSigned: false,
    companySigned: false,
    farmerSignedAt: undefined,
    companySignedAt: undefined,
    signedAt: undefined,
    generatedAt: new Date(),
  };

  await contract.save();

  res.json({ success: true, message: "Farmer approved and agreement generated", contract });
});

exports.rejectApplicant = asyncHandler(async (req, res) => {
  const { contractId, farmerId } = req.body;
  if (!farmerId) throw AppError.badRequest("farmerId is required");

  const contract = await loadOwnedContract(contractId, req.user._id);

  const applicant = contract.applicants.find(
    (a) => String(a.farmer?._id || a.farmer) === String(farmerId)
  );
  if (!applicant) throw AppError.notFound("That farmer has not applied to this contract");
  if (applicant.status === "approved") {
    throw AppError.badRequest("An approved farmer cannot be rejected — cancel the contract instead");
  }

  applicant.status = "rejected";
  applicant.reviewedAt = new Date();
  await contract.save();

  res.json({ success: true, message: "Application rejected" });
});

exports.cancelContract = asyncHandler(async (req, res) => {
  const contract = await loadOwnedContract(req.params.id, req.user._id);

  if (["completed", "cancelled"].includes(contract.status)) {
    throw AppError.badRequest(`This contract is already ${contract.status}`);
  }
  if (contract.payment.fundedAmount > 0) {
    throw AppError.badRequest(
      "This contract has funds committed and cannot be cancelled. Contact support to resolve it."
    );
  }

  contract.status = "cancelled";
  contract.cancelledAt = new Date();
  await contract.save();

  res.json({ success: true, message: "Contract cancelled" });
});

/* ------------------------------------------------------------------ *
 * Farmer: my contracts, signing, harvest
 * ------------------------------------------------------------------ */

exports.getFarmerContracts = asyncHandler(async (req, res) => {
  const contracts = await Contract.find({ "applicants.farmer": req.user._id })
    .populate("company", "name email companyDetails")
    .populate("applicants.farmer", "name")
    .sort({ createdAt: -1 });

  res.json({ success: true, count: contracts.length, contracts });
});

exports.signAgreement = asyncHandler(async (req, res) => {
  const { contractId } = req.body;
  if (!contractId) throw AppError.badRequest("contractId is required");

  const contract = await Contract.findById(contractId)
    .populate("company", "name email")
    .populate("applicants.farmer", "name email");

  if (!contract) throw AppError.notFound("Contract not found");
  if (!contract.agreement?.text) {
    throw AppError.badRequest("No agreement has been generated for this contract yet");
  }

  const isCompany = contract.isOwnedBy(req.user._id);
  const isFarmer = contract.isApprovedFarmer(req.user._id);

  // Previously this returned "signed successfully" for anyone, including
  // users with no relationship to the contract.
  if (!isCompany && !isFarmer) {
    throw AppError.forbidden("You are not a party to this contract");
  }

  if (isCompany) {
    if (contract.agreement.companySigned) throw AppError.conflict("Company has already signed");
    contract.agreement.companySigned = true;
    contract.agreement.companySignedAt = new Date();
  }

  if (isFarmer) {
    if (contract.agreement.farmerSigned) throw AppError.conflict("You have already signed");
    contract.agreement.farmerSigned = true;
    contract.agreement.farmerSignedAt = new Date();
  }

  if (contract.agreement.farmerSigned && contract.agreement.companySigned) {
    contract.agreement.isSigned = true;
    contract.agreement.signedAt = new Date();
    contract.status = "active";
  }

  await contract.save();

  res.json({
    success: true,
    message: contract.agreement.isSigned
      ? "Agreement fully executed — contract is now active"
      : "Signature recorded, waiting for the other party",
    contract,
  });
});

exports.markReadyForSale = asyncHandler(async (req, res) => {
  const { contractId } = req.body;
  const contract = await loadFarmerContract(contractId, req.user._id);

  if (contract.status !== "active") {
    throw AppError.badRequest("Only active contracts can be marked ready for sale");
  }
  if (contract.readyForSale) throw AppError.conflict("This contract is already marked ready");

  contract.readyForSale = true;
  contract.readyForSaleAt = new Date();
  contract.readyForSaleBy = req.user._id;

  await contract.save();

  res.json({ success: true, message: "Harvest marked ready for sale" });
});

/* ------------------------------------------------------------------ *
 * Payments — server-authoritative amounts
 * ------------------------------------------------------------------ */

/**
 * Company funds a scheduled stage.
 *
 * The amount comes from `contract.paymentSchedule`, never from the request.
 * This replaces the old `POST /stage/pay` which marked a stage paid with no
 * payment evidence at all.
 */
exports.createStageOrder = asyncHandler(async (req, res) => {
  requirePaymentsConfigured();

  const { contractId, stage } = req.body;
  if (!stage) throw AppError.badRequest("stage is required");

  const contract = await loadOwnedContract(contractId, req.user._id, { populate: false });

  if (contract.status !== "active") {
    throw AppError.badRequest("Payments can only be made on an active contract");
  }

  const stageName = String(stage).toLowerCase();
  const entry = contract.paymentSchedule.find((s) => String(s.stage) === stageName);

  if (!entry) throw AppError.notFound("That stage is not part of this contract's schedule");
  if (entry.status === "paid") throw AppError.conflict("This stage is already funded");
  if (entry.amount <= 0) throw AppError.badRequest("This stage has no amount to fund");

  const { order, amountPaise } = await razorpay.createOrder({
    amount: entry.amount,
    receipt: `stage_${contract._id}_${stageName}`,
    notes: { contractId: String(contract._id), stage: stageName },
  });

  const payment = await Payment.create({
    purpose: "contract_stage",
    contract: contract._id,
    stage: stageName,
    payer: req.user._id,
    amount: entry.amount,
    amountPaise,
    razorpayOrderId: order.id,
  });

  res.status(201).json({
    success: true,
    stage: stageName,
    amount: entry.amount,
    payment: {
      keyId: razorpay.publicKeyId(),
      razorpayOrderId: order.id,
      amount: amountPaise,
      currency: "INR",
    },
    paymentId: payment._id,
  });
});

exports.verifyStagePayment = asyncHandler(async (req, res) => {
  const { contractId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

  const contract = await loadOwnedContract(contractId, req.user._id, { populate: false });

  const payment = await verifyCallback({
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
    razorpaySignature: razorpay_signature,
    contract,
    userId: req.user._id,
  });

  const settled = await settlePayment(contract, payment, {
    stage: payment.stage,
    type: payment.stage,
  });

  res.json({
    success: true,
    message: `${payment.stage} stage funded`,
    payment: settled.payment,
    fundedAmount: settled.payment.fundedAmount,
    remainingAmount: settled.payment.remainingAmount,
    contractStatus: settled.status,
  });
});

/**
 * Company settles the outstanding balance after all stages are funded.
 *
 * Previously `POST /final/pay` marked the contract completed with no payment
 * evidence, and `createFinalOrder` recomputed the amount as
 * `totalAmount - fundedAmount` — which double-charged anyone who had paid an
 * advance (since `advancePaid` wasn't part of that subtraction).
 * Now it uses the recomputed `remainingAmount`.
 */
exports.createFinalOrder = asyncHandler(async (req, res) => {
  requirePaymentsConfigured();

  const contract = await loadOwnedContract(req.body.contractId, req.user._id, { populate: false });

  if (contract.status !== "active") {
    throw AppError.badRequest("Only active contracts can be settled");
  }
  if (!contract.allStagesPaid()) {
    throw AppError.badRequest("All scheduled stages must be funded before final settlement");
  }

  contract.recalculatePayments();
  const amount = contract.payment.remainingAmount;

  if (amount <= 0) throw AppError.badRequest("There is no outstanding balance on this contract");

  const { order, amountPaise } = await razorpay.createOrder({
    amount,
    receipt: `final_${contract._id}`,
    notes: { contractId: String(contract._id) },
  });

  const payment = await Payment.create({
    purpose: "contract_final",
    contract: contract._id,
    payer: req.user._id,
    amount,
    amountPaise,
    razorpayOrderId: order.id,
  });

  res.status(201).json({
    success: true,
    amount,
    payment: {
      keyId: razorpay.publicKeyId(),
      razorpayOrderId: order.id,
      amount: amountPaise,
      currency: "INR",
    },
    paymentId: payment._id,
  });
});

exports.verifyFinalPayment = asyncHandler(async (req, res) => {
  const { contractId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

  const contract = await loadOwnedContract(contractId, req.user._id, { populate: false });

  const payment = await verifyCallback({
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
    razorpaySignature: razorpay_signature,
    contract,
    userId: req.user._id,
  });

  const settled = await settlePayment(contract, payment, { type: "final" });

  res.json({
    success: true,
    message: "Final settlement complete",
    payment: settled.payment,
    contractStatus: settled.status,
  });
});

/**
 * Company records an off-platform payment (bank transfer, cheque, cash).
 *
 * Real farming deals happen offline; without this the ledger can't be closed.
 * It is explicit, audited, and company-only — not a silent "mark as paid".
 */
exports.recordManualPayment = asyncHandler(async (req, res) => {
  const contract = await loadOwnedContract(req.body.contractId, req.user._id, { populate: false });

  if (contract.status !== "active") {
    throw AppError.badRequest("Only active contracts can receive payments");
  }

  const amount = requireNumber(req.body.amount, "Amount", { min: 1 });
  const type = requireEnum(
    req.body.type || "installment",
    ["advance", "installment", "final", ...STAGES],
    "Payment type"
  );

  contract.recalculatePayments();

  if (amount > contract.payment.remainingAmount) {
    throw AppError.badRequest(
      `Amount exceeds the outstanding balance of ₹${contract.payment.remainingAmount}`
    );
  }

  const payment = await Payment.create({
    purpose: "contract_advance",
    contract: contract._id,
    payer: req.user._id,
    amount,
    amountPaise: Math.round(amount * 100),
    razorpayOrderId: `manual_${contract._id}_${Date.now()}`,
    status: "paid",
    capturedAt: new Date(),
    failureReason: optionalString(req.body.reference, "Reference", { max: 200 }),
  });

  const settled = await settlePayment(contract, payment, { type });

  res.json({
    success: true,
    message: "Offline payment recorded",
    payment: settled.payment,
    contractStatus: settled.status,
  });
});

/* ------------------------------------------------------------------ *
 * Company details + documents
 * ------------------------------------------------------------------ */

exports.updateCompanyDetails = asyncHandler(async (req, res) => {
  // The old version did `user.companyDetails = req.body` (mass assignment)
  // and referenced an unimported `User` model, so every call threw a 500.
  const allowed = pick(req.body, [
    "companyName",
    "phone",
    "address",
    "city",
    "state",
    "pincode",
    "gstin",
  ]);

  const user = await User.findById(req.user._id);
  if (!user) throw AppError.notFound("User not found");
  if (user.role !== "company") throw AppError.forbidden("Only company accounts have company details");

  user.companyDetails = {
    ...(user.companyDetails?.toObject?.() || {}),
    ...allowed,
  };

  await user.save();

  res.json({ success: true, message: "Company details updated", companyDetails: user.companyDetails });
});

exports.getContract = asyncHandler(async (req, res) => {
  const contract = await Contract.findById(req.params.id)
    .populate("company", "name email companyDetails")
    .populate("applicants.farmer", "name email");

  if (!contract) throw AppError.notFound("Contract not found");

  const viewerId = req.user._id;
  const isParty =
    contract.isOwnedBy(viewerId) ||
    contract.isApprovedFarmer(viewerId) ||
    contract.applicants.some((a) => String(a.farmer?._id || a.farmer) === String(viewerId));

  if (!isParty && req.user.role !== "admin") throw AppError.forbidden();

  res.json({ success: true, contract });
});

exports.downloadAgreement = asyncHandler(async (req, res) => {
  const contract = await Contract.findById(req.params.id)
    .populate("company", "name email companyDetails")
    .populate("applicants.farmer", "name email");

  if (!contract) throw AppError.notFound("Contract not found");

  const viewerId = req.user._id;
  const isParty = contract.isOwnedBy(viewerId) || contract.isApprovedFarmer(viewerId);

  if (!isParty && req.user.role !== "admin") throw AppError.forbidden();

  if (!contract.approvedFarmer) {
    throw AppError.badRequest("An agreement is generated once a farmer is approved");
  }

  streamAgreementPdf(res, contract);
});

/* ------------------------------------------------------------------ *
 * Admin
 * ------------------------------------------------------------------ */

exports.getAllContracts = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const query = status ? { status } : {};

  const contracts = await Contract.find(query)
    .populate("company", "name email companyDetails")
    .populate("applicants.farmer", "name email")
    .sort({ createdAt: -1 })
    .limit(300);

  res.json({ success: true, count: contracts.length, contracts });
});
