const mongoose = require("mongoose");
const Contract = require("../models/Contract");

const sameId = (a, b) => a && b && String(a._id || a) === String(b._id || b);
const isOwner = (contract, user) => user.role === "company" && sameId(contract.company, user._id);
const isApprovedFarmer = (contract, user) => user.role === "farmer" && contract.applicants.some(
  (applicant) => applicant.status === "approved" && sameId(applicant.farmer, user._id)
);

// 1. Read the contract ID; 2. Check its parties; 3. Deny access before the controller runs.
const contractAccess = (access, source = "body") => async (req, res, next) => {
  const id = source === "params" ? req.params.id : req.body?.contractId;
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) {
    return res.status(400).json({ message: "A valid contract ID is required." });
  }
  try {
    const contract = await Contract.findById(id);
    const allowed = contract && (
      access === "application" ||
      (access === "owner" && isOwner(contract, req.user)) ||
      (access === "farmer" && isApprovedFarmer(contract, req.user)) ||
      (access === "party" && (isOwner(contract, req.user) || isApprovedFarmer(contract, req.user)))
    );
    if (!allowed) return res.status(404).json({ message: "Contract not found or access denied." });
    req.contract = contract;
    return next();
  } catch (error) {
    return res.status(500).json({ message: "Unable to access the contract. Please try again." });
  }
};

module.exports = { contractAccess, sameId };
