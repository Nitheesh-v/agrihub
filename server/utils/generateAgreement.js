const money = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString("en-IN", { dateStyle: "medium" }) : "Not specified";

/**
 * Render the plain-text contract agreement.
 *
 * Callers MUST pass populated documents. The previous version was called with a
 * raw ObjectId for `farmer`, so every generated agreement read "Farmer" and
 * "Company" instead of the real names.
 *
 * @param {object} contract  Contract document with `company` populated
 * @param {object} farmer    User document (the approved farmer)
 */
const generateAgreement = (contract, farmer) => {
  const companyName = contract.company?.companyDetails?.companyName ||
    contract.company?.name ||
    "Company";
  const companyEmail = contract.company?.email || "not provided";
  const farmerName = farmer?.name || "Farmer";
  const farmerEmail = farmer?.email || "not provided";

  const riskSharing = contract.riskSharing?.enabled
    ? `Farmer bears ${contract.riskSharing.farmerPercentage}% / Company bears ${contract.riskSharing.companyPercentage}%`
    : "Risk sharing not enabled for this contract.";

  const insurance = contract.insurance?.provider
    ? `Provider: ${contract.insurance.provider}\nCoverage: ${money(contract.insurance.coverageAmount)}\nStatus: ${contract.insurance.status}`
    : "No crop insurance attached to this contract.";

  const stages = (contract.paymentSchedule || [])
    .map(
      (stage, index) =>
        `  ${index + 1}. ${String(stage.stage).padEnd(8)} ${money(stage.amount).padEnd(18)} due ${formatDate(stage.dueDate)}`
    )
    .join("\n") || "  No staged payments defined.";

  const terms = [
    "1. The Farmer agrees to cultivate and deliver the crop described above.",
    "2. The Company agrees to purchase the crop at the agreed price.",
    "3. Stage payments are released as each growth stage is completed and funded.",
    "4. The final balance is settled on delivery of the harvest.",
    "5. Risk sharing and insurance apply only where stated as enabled.",
    "6. Either party may terminate before the agreement is signed by both parties.",
  ].join("\n");

  return `
CONTRACT FARMING AGREEMENT
==========================

CROP DETAILS
------------
Crop:      ${contract.cropName}
Quantity:  ${contract.quantity} ${contract.unit || "kg"}
Rate:      ${money(contract.price)} per ${contract.unit || "kg"}
Location:  ${contract.location || "Not specified"}
Harvest:   ${formatDate(contract.expectedHarvestDate)}

PARTIES
-------
Company: ${companyName}
Email:   ${companyEmail}

Farmer:  ${farmerName}
Email:   ${farmerEmail}

PAYMENT TERMS
-------------
Contract value:  ${money(contract.payment?.totalAmount)}
Funded to date:  ${money(contract.payment?.fundedAmount)}
Remaining:       ${money(contract.payment?.remainingAmount)}

Staged payments:
${stages}

RISK SHARING
------------
${riskSharing}

CROP INSURANCE
--------------
${insurance}

TERMS & CONDITIONS
------------------
${terms}

SIGNATURES
----------
Farmer signed:  ${contract.agreement?.farmerSigned ? `Yes (${farmerName})` : "No"}
Company signed: ${contract.agreement?.companySigned ? `Yes (${companyName})` : "No"}

Farmer signature:  ${contract.agreement?.farmerSigned ? farmerName : "____________________"}
Company signature: ${contract.agreement?.companySigned ? companyName : "____________________"}

Agreement generated on ${new Date().toLocaleString("en-IN")}.
Document version ${contract.agreement?.version || 1}.
`.trim();
};

module.exports = generateAgreement;
