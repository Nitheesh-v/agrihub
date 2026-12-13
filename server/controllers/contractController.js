const Contract = require("../models/Contract");
const User = require("../models/User");
const mongoose = require("mongoose");
const { sameId } = require("../middleware/contractAccess");

// Farmers see their own application, not other applicants or private agreement details.
const farmerView = (contract, userId) => {
  const view = contract.toObject();
  view.applicants = view.applicants.filter((applicant) => sameId(applicant.farmer, userId));
  if (!view.applicants.some((applicant) => applicant.status === "approved")) {
    delete view.agreement;
    delete view.paymentHistory;
    delete view.demo;
  }
  return view;
};

const generateAgreement = require("../utils/generateAgreement");

const { createAgreementPdf } = require("../services/agreementPdf");

const toPaise = (value) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  const paise = Math.round(value * 100);
  return Number.isSafeInteger(paise) && Math.abs(value * 100 - paise) <= 0.000001 ? paise : null;
};

exports.createContract = async (req, res) => {
  // 1. Validate company-provided crop, stage, risk and insurance terms.
  const { cropName, quantity, price, location, paymentSchedule, riskSharing, insurance } = req.body || {};
  const unitPaise = toPaise(price);
  if (typeof cropName !== "string" || !cropName.trim() || cropName.trim().length > 100 ||
      typeof location !== "string" || !location.trim() || location.trim().length > 150 ||
      !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1000000 || !unitPaise ||
      !Number.isSafeInteger(unitPaise * quantity) || !Array.isArray(paymentSchedule) || paymentSchedule.length > 3) {
    return res.status(400).json({ message: "Enter a crop, location, positive whole-number quantity, valid price and up to three funding stages." });
  }
  const totalPaise = unitPaise * quantity;
  const stages = [];
  const seen = new Set();
  let stageTotal = 0;
  for (const stage of paymentSchedule) {
    const name = typeof stage?.stage === "string" ? stage.stage.toLowerCase() : "";
    const amount = toPaise(stage?.amount);
    if (!["sowing", "growth", "harvest"].includes(name) || seen.has(name) || amount === null || (amount > 0 && amount < 100)) {
      return res.status(400).json({ message: "Each funding stage must be unique and either zero or at least ₹1, with up to two decimal places." });
    }
    seen.add(name);
    stageTotal += amount;
    if (!Number.isSafeInteger(stageTotal) || stageTotal > totalPaise) return res.status(400).json({ message: "Stage funding cannot exceed the contract value." });
    if (amount > 0) stages.push({ stage: name, amount: amount / 100, status: "pending" });
  }
  if (totalPaise - stageTotal > 0 && totalPaise - stageTotal < 100) {
    return res.status(400).json({ message: "The remaining final amount must be zero or at least ₹1 for Test Mode checkout." });
  }
  let risk = { enabled: false };
  if (riskSharing !== undefined && (!riskSharing || typeof riskSharing !== "object" || typeof riskSharing.enabled !== "boolean")) {
    return res.status(400).json({ message: "Provide valid risk-sharing settings." });
  }
  if (riskSharing?.enabled) {
    const { farmerPercentage, companyPercentage } = riskSharing;
    if (typeof farmerPercentage !== "number" || typeof companyPercentage !== "number" ||
        !Number.isFinite(farmerPercentage) || !Number.isFinite(companyPercentage) ||
        farmerPercentage < 0 || companyPercentage < 0 || farmerPercentage > 100 || companyPercentage > 100 ||
        Math.abs(farmerPercentage + companyPercentage - 100) > 0.000001) {
      return res.status(400).json({ message: "Risk shares must be between 0 and 100 and total 100%." });
    }
    risk = { enabled: true, farmerPercentage, companyPercentage };
  }
  let cover;
  if (insurance !== undefined) {
    if (!insurance || typeof insurance !== "object" || typeof insurance.provider !== "string" || insurance.provider.trim().length > 150) {
      return res.status(400).json({ message: "Provide a valid insurance provider and coverage." });
    }
    const provider = insurance.provider.trim();
    const coverage = toPaise(insurance.coverageAmount);
    if (coverage === null || (provider && coverage < 1) || (!provider && coverage !== 0)) {
      return res.status(400).json({ message: "Provide both an insurance provider and a positive coverage amount, or leave both blank." });
    }
    if (provider) cover = { provider, coverageAmount: coverage / 100, status: "Declared, unverified" };
  }
  try {
    // 2. Save only validated terms; the authenticated company owns the open contract.
    const contract = await Contract.create({ company: req.user._id, cropName: cropName.trim(), quantity, price: unitPaise / 100,
      location: location.trim(), payment: { totalAmount: totalPaise / 100, fundedAmount: 0, finalPayable: totalPaise / 100 },
      paymentSchedule: stages, riskSharing: risk, ...(cover ? { insurance: cover } : {}), status: "open" });
    // 3. Return the saved contract; no real payment or insurance verification has occurred.
    return res.status(201).json(contract);
  } catch {
    return res.status(500).json({ message: "Unable to create the contract. Please try again." });
  }
};
// 👨‍🌾 Farmer views contracts
exports.getContracts = async (req, res) => {
  try {
    // 1. The verified farmer requests open opportunities.
    // 2. Retrieve open contracts and hide other farmers' applications.
    const contracts = await Contract.find({ status: "open" }).populate("company", "name email companyDetails");
    // 3. Return only the farmer's own application details.
    return res.json(contracts.map((contract) => farmerView(contract, req.user._id)));
  } catch (error) {
    return res.status(500).json({ message: "Unable to load contracts." });
  }
};

exports.applyContract = async (req, res) => {
  // 1. Contract ID and authenticated farmer were checked by middleware.
  if (req.user.verification?.status !== "verified") {
    return res.status(403).json({ message: "Please verify your account first." });
  }
  try {
    // 2. Apply atomically only while the contract is open and not already applied to.
    const updated = await Contract.findOneAndUpdate(
      { _id: req.contract._id, status: "open", "applicants.farmer": { $ne: req.user._id } },
      { $push: { applicants: { farmer: req.user._id, status: "pending" } } },
      { new: true }
    );
    // 3. Tell the farmer whether the application was accepted.
    if (!updated) return res.status(409).json({ message: "Contract is closed or you have already applied." });
    return res.json({ message: "Applied successfully." });
  } catch (error) {
    return res.status(500).json({ message: "Unable to apply for the contract." });
  }
};

exports.getCompanyContracts = async (req, res) => {
  try {
    // 1. The authenticated company requests its contracts.
    // 2. Load only its records and relevant applicant details.
    const contracts = await Contract.find({ company: req.user.id })
      .populate("company", "name email companyDetails").populate("applicants.farmer", "name email");
    // 3. Return the company's records to the frontend.
    return res.json(contracts);
  } catch {
    return res.status(500).json({ message: "Unable to load company contracts." });
  }
};
// 🏢 Company approves farmer

exports.approveFarmer = async (req, res) => {
  // 1. The owner supplies the applicant to approve.
  const { farmerId } = req.body || {};
  if (typeof farmerId !== "string" || !mongoose.isValidObjectId(farmerId)) {
    return res.status(400).json({ message: "A valid farmer ID is required." });
  }
  try {
    // 2. Approve one pending applicant atomically, only while the contract is open.
    const farmer = await User.findById(farmerId);
    if (!farmer || farmer.role !== "farmer") return res.status(404).json({ message: "Farmer not found." });
    const farmerObjectId = new mongoose.Types.ObjectId(farmerId);
    const agreementText = generateAgreement({ ...req.contract.toObject(), company: req.user }, farmer);
    const contract = await Contract.findOneAndUpdate(
      { _id: req.contract._id, company: req.user._id, status: "open", applicants: { $elemMatch: { farmer: farmerObjectId, status: "pending" } } },
      { $set: { status: "approved", "applicants.$[chosen].status": "approved", "applicants.$[other].status": "rejected", agreement: { text: agreementText, isSigned: false, farmerSigned: false, companySigned: false } } },
      { arrayFilters: [{ "chosen.farmer": farmerObjectId }, { "other.farmer": { $ne: farmerObjectId } }], new: true }
    );
    // 3. Return the outcome without allowing an existing agreement to be replaced.
    if (!contract) return res.status(409).json({ message: "Contract is closed or this application is not pending." });
    return res.json({ message: "Farmer approved." });
  } catch (error) {
    return res.status(500).json({ message: "Unable to approve the farmer." });
  }
};

exports.getFarmerContracts = async (req, res) => {
  try {
    // 1. The authenticated farmer requests their applications.
    // 2. Find matching contracts and remove other applicants' information.
    const contracts = await Contract.find({ "applicants.farmer": req.user._id })
      .populate("company", "name email companyDetails");
    // 3. Return the farmer's applications to the frontend.
    return res.json(contracts.map((contract) => farmerView(contract, req.user._id)));
  } catch (error) {
    return res.status(500).json({ message: "Unable to load your contracts." });
  }
};

exports.signAgreement = async (req, res) => {
  // 1. The contract and signing party were checked by middleware.
  try {
    // 2. Record each signature atomically; only an approved agreement may be signed.
    const isCompany = req.user.role === "company";
    const party = isCompany ? { company: req.user._id } : { applicants: { $elemMatch: { farmer: req.user._id, status: "approved" } } };
    const signatureField = isCompany ? "agreement.companySigned" : "agreement.farmerSigned";
    const contract = await Contract.findOneAndUpdate(
      { _id: req.contract._id, status: { $in: ["approved", "active"] }, "agreement.text": { $exists: true, $ne: "" }, ...party },
      { $set: { [signatureField]: true } },
      { new: true }
    );
    if (!contract) return res.status(409).json({ message: "This agreement is not available for signing." });
    await Contract.updateOne(
      { _id: req.contract._id, status: "approved", "agreement.companySigned": true, "agreement.farmerSigned": true },
      { $set: { "agreement.isSigned": true, "agreement.signedAt": new Date(), status: "active" } }
    );
    // 3. Confirm the signature to the frontend.
    return res.json({ message: "Agreement signed successfully." });
  } catch (error) {
    return res.status(500).json({ message: "Unable to sign the agreement." });
  }
};

exports.downloadAgreement = async (req, res) => {
  // 1. The contract ID and authorized party were checked by middleware.
  try {
    // 2. Populate the parties and build a PDF from the saved agreement data.
    const contract = await req.contract.populate([
      { path: "company", select: "name email" },
      { path: "applicants.farmer", select: "name email" },
    ]);
    const doc = createAgreementPdf(contract);
    // 3. Return the PDF to the frontend without changing the agreement or signatures.
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "attachment; filename=agreement.pdf");
    doc.on("error", (error) => {
      console.error("Agreement PDF stream error:", error);
      if (!res.headersSent) res.status(500).json({ message: "Unable to generate the agreement." });
      else res.destroy(error);
    });
    doc.pipe(res);
  } catch (error) {
    console.error("Agreement PDF error:", error);
    if (!res.headersSent) res.status(500).json({ message: "Unable to generate the agreement." });
    else res.destroy(error);
  }
};

exports.updateCompanyDetails = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    if (user.role !== "company") {
      return res.status(403).json({ message: "Only company allowed" });
    }

    user.companyDetails = req.body;

    await user.save();

    res.json({ message: "Company details updated", user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.markReadyForSale = async (req, res) => {
  try {
    // 1. Use the contract checked for the approved farmer.
    const contract = req.contract;
    // 2. Require both signatures before updating the contract.
    if (contract.status !== "active" || !contract.agreement?.isSigned) {
      return res.status(409).json({ message: "The agreement must be signed before marking the crop ready." });
    }

    contract.readyForSale = true;

    await contract.save();

    // 3. Confirm the update to the farmer.
    res.json({ message: "Farming marked as ready for sale." });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};