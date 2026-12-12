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

const PDFDocument = require("pdfkit");

// 🏢 Company creates contract
exports.createContract = async (req, res) => {
  try {
    const {
      cropName,
      quantity,
      price,
      location,
      paymentSchedule,
    } = req.body;

    if (!paymentSchedule || !Array.isArray(paymentSchedule)) {
      return res.status(400).json({ message: "Invalid payment schedule" });
    }

    const cropValue = Number(price) * Number(quantity);

    const contract = await Contract.create({
      company: req.user._id,
      cropName,
      quantity,
      price,
      location,

      payment: {
        totalAmount: cropValue,

        fundedAmount: 0,

        // ✅ FIXED
        finalPayable: cropValue,
        remainingAmount: cropValue,
      },

      paymentSchedule: paymentSchedule.map((s) => ({
        stage: s.stage.toLowerCase(),
        amount: Number(s.amount),
        status: "pending",
      })),

      paymentHistory: [],
      applicants: [],
      status: "open",
    });

    res.status(201).json(contract);

  } catch (err) {
    console.error("🔥 CREATE CONTRACT ERROR:", err);
    res.status(500).json({ message: err.message });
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

// 🏢 Company view own contracts
exports.getCompanyContracts = async (req, res) => {
  try {
    const contracts = await Contract.find({
      company: req.user.id,
    })
      .populate("company", "name email companyDetails") // ✅ ADD THIS
      .populate("applicants.farmer", "name email");

    res.json(contracts);
  } catch (error) {
    res.status(500).json({ message: error.message });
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
  try {
    const contract = await req.contract.populate([
      { path: "company", select: "name email" },
      { path: "applicants.farmer", select: "name email" },
    ]);

    if (!contract) {
      return res.status(404).json({ message: "Contract not found" });
    }

    // ✅ Get approved farmers
    const approvedFarmers = contract.applicants.filter(
      (a) => a.status === "approved",
    );

    const doc = new PDFDocument();

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "attachment; filename=agreement.pdf");

    doc.pipe(res);

    // ===== PDF CONTENT =====
    doc.fontSize(18).text("Contract Agreement", { align: "center" });
    doc.moveDown();
    doc.fontSize(10).text("Payment figures are unverified and are not proof of payment.");
    doc.moveDown();

    doc.fontSize(12).text(`Crop: ${contract.cropName}`);
    doc.text(`Quantity: ${contract.quantity}`);
    doc.text(`Price: Rs. ${contract.price}`);
    doc.text(`Location: ${contract.location}`);
    doc.moveDown();

    doc.text(`Company: ${contract.company?.name}`);
    doc.text(`Email: ${contract.company?.email}`);
    doc.moveDown();

    doc.text("Approved Farmers:");
    if (approvedFarmers.length === 0) {
      doc.text("No farmers approved yet");
    } else {
      approvedFarmers.forEach((a, index) => {
        doc.text(`${index + 1}. ${a.farmer?.name}`);
      });
    }

    doc.moveDown();

    doc.text(`Advance Paid: Rs. ${contract.payment?.advancePaid || 0}`);

    doc.moveDown();
    doc.text(`Status: ${contract.agreement?.isSigned ? "Signed Agreement" : "Pending Signatures"}`);
    doc.text(`Date: ${new Date().toLocaleDateString()}`);

    doc.moveDown();
    doc.moveDown();
    doc.text("Crop Insurance:");

    if (contract.insurance?.provider) {
      console.log(contract.insurance?.provider);
      doc.text(`Provider: ${contract.insurance.provider}`);
      doc.text(`Coverage: Rs. ${contract.insurance.coverageAmount}`);
      doc.text(`Status: ${contract.insurance.status}`);
    } else {
      doc.text("No Insurance");
    }

    doc.text("Risk Sharing:");

    if (contract.riskSharing?.enabled) {
      doc.text(`Farmer: ${contract.riskSharing.farmerPercentage}%`);
      doc.text(`Company: ${contract.riskSharing.companyPercentage}%`);
    } else {
      doc.text("Not Enabled");
    }
    doc.moveDown();
    doc.text("Signatures:");

    // 👨‍🌾 Farmer Name
    const farmerName = approvedFarmers[0]?.farmer?.name || "N/A";

    // 🏢 Company Name
    const companyName = contract.company?.name || "N/A";

    doc.text(
      `Farmer Signed: ${contract.agreement?.farmerSigned ? "Yes" : "No"}`,
    );
    doc.text(
      `Company Signed: ${contract.agreement?.companySigned ? "Yes" : "No"}`,
    );

    doc.moveDown();

    // ✅ Replace dashed lines with names
    doc.text(`Farmer: ${farmerName}`);
    doc.text(`Company: ${companyName}`);

    doc.moveDown();
    doc.text(
      `Final Agreement: ${
        contract.agreement?.isSigned ? "Completed" : "Pending"
      }`,
    );
    doc.text(`Farmer Signature: ${farmerName}`);
    doc.text(`Company Signature: ${companyName}`);
    doc.end();
  } catch (error) {
    console.error("PDF ERROR:", error);
    res.status(500).json({ message: error.message });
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