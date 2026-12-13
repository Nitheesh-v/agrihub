const generateAgreement = (contract, farmer) => {
  // ✅ Get company & farmer details
  const companyName = contract.company?.name || "Company";
  const companyEmail = contract.company?.email || "N/A";

  const farmerName = farmer?.name || "Farmer";

  // ✅ Risk Sharing
  let riskText = "Not Enabled";
  if (contract.riskSharing?.enabled) {
    riskText = `Farmer ${contract.riskSharing.farmerPercentage}% | Company ${contract.riskSharing.companyPercentage}%`;
  }

  // ✅ Insurance
  let insuranceText = "No Insurance";
  if (contract.insurance?.provider) {
    insuranceText = `
Provider: ${contract.insurance.provider}
Coverage: ₹${contract.insurance.coverageAmount}
Status: ${contract.insurance.status}
    `;
  }

  const stages = (contract.paymentSchedule || []).filter((stage) => stage.amount > 0)
    .map((stage) => `${stage.stage}: Rs. ${stage.amount}`).join("\n") || "No stage funding specified";

  return `
CONTRACT AGREEMENT

----------------------------------------

Crop: ${contract.cropName}
Quantity: ${contract.quantity}
Price: Rs. ${contract.price}
Location: ${contract.location || "N/A"}

----------------------------------------

Company: ${companyName}
Email: ${companyEmail}

Farmer: ${farmerName}

----------------------------------------

💰 Payment Details:

Total Amount: Rs. ${contract.payment?.totalAmount || 0}
Stage funding (declared amounts, not proof of payment):
${stages}

----------------------------------------

📊 Risk Sharing:
${riskText}

----------------------------------------

🌧️ Crop Insurance:
${insuranceText}

----------------------------------------

📜 Terms & Conditions:

1. Farmer agrees to cultivate and deliver the crop.
2. Company agrees to purchase at agreed price.
3. Payment will be completed after harvest.
4. Risk-sharing terms are as declared above. Any insurance details are unverified; coverage must be confirmed independently.

----------------------------------------

📅 Date: ${new Date().toLocaleDateString()}

----------------------------------------

✍️ Signatures:

Current signature status is shown separately in the agreement view and PDF.

----------------------------------------
`;
};

module.exports = generateAgreement;
