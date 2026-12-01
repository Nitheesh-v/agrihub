const PDFDocument = require("pdfkit");

const money = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString("en-IN", { dateStyle: "medium" }) : "Not specified";

/**
 * Stream a contract agreement as a PDF into `res`.
 *
 * Extracted from the controller so the HTTP concern (headers, piping) and the
 * document layout live apart, and so the layout can be unit tested.
 */
const streamAgreementPdf = (res, contract) => {
  const doc = new PDFDocument({ margin: 56, size: "A4" });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="agreement-${String(contract._id).slice(-6)}.pdf"`
  );

  doc.pipe(res);

  const heading = (text) => {
    doc.moveDown(0.6).fontSize(11).fillColor("#14532d").text(text.toUpperCase(), {
      characterSpacing: 1,
    });
    doc.moveDown(0.2).strokeColor("#d1d5db").lineWidth(0.5);
    const y = doc.y;
    doc.moveTo(56, y).lineTo(539, y).stroke();
    doc.moveDown(0.4).fillColor("#111827").fontSize(10);
  };

  const row = (label, value) => {
    doc.fontSize(10).fillColor("#6b7280").text(`${label}: `, { continued: true });
    doc.fillColor("#111827").text(String(value ?? "—"));
  };

  // Title block
  doc.fontSize(20).fillColor("#14532d").text("Contract Farming Agreement", { align: "center" });
  doc.moveDown(0.3);
  doc
    .fontSize(9)
    .fillColor("#6b7280")
    .text(`Reference ${contract._id}`, { align: "center" });
  doc.moveDown(1);

  heading("Crop details");
  row("Crop", contract.cropName);
  row("Quantity", `${contract.quantity} ${contract.unit || "kg"}`);
  row("Rate", `${money(contract.price)} per ${contract.unit || "kg"}`);
  row("Location", contract.location);
  row("Expected harvest", formatDate(contract.expectedHarvestDate));

  heading("Parties");
  row("Company", contract.company?.companyDetails?.companyName || contract.company?.name);
  row("Company email", contract.company?.email);

  const approved = (contract.applicants || []).filter((a) => a.status === "approved");
  if (approved.length === 0) {
    row("Approved farmer", "None yet");
  } else {
    approved.forEach((a, i) => row(`Farmer ${i + 1}`, a.farmer?.name || "—"));
  }

  heading("Payment terms");
  row("Contract value", money(contract.payment?.totalAmount));
  row("Funded to date", money(contract.payment?.fundedAmount));
  row("Remaining", money(contract.payment?.remainingAmount));

  if (contract.paymentSchedule?.length) {
    doc.moveDown(0.4);
    contract.paymentSchedule.forEach((stage) => {
      doc
        .fontSize(9)
        .fillColor(stage.status === "paid" ? "#15803d" : "#6b7280")
        .text(
          `• ${String(stage.stage).padEnd(9)} ${money(stage.amount)} — ${stage.status}` +
            (stage.dueDate ? ` (due ${formatDate(stage.dueDate)})` : "")
        );
    });
  }

  heading("Risk sharing");
  doc
    .fontSize(10)
    .fillColor("#111827")
    .text(
      contract.riskSharing?.enabled
        ? `Farmer: ${contract.riskSharing.farmerPercentage}%   Company: ${contract.riskSharing.companyPercentage}%`
        : "Not enabled"
    );

  heading("Crop insurance");
  if (contract.insurance?.provider) {
    row("Provider", contract.insurance.provider);
    row("Coverage", money(contract.insurance.coverageAmount));
    row("Status", contract.insurance.status);
  } else {
    doc.fontSize(10).fillColor("#111827").text("No insurance attached");
  }

  heading("Signatures");
  row("Farmer signed", contract.agreement?.farmerSigned ? "Yes" : "No");
  row("Company signed", contract.agreement?.companySigned ? "Yes" : "No");
  row("Agreement status", contract.agreement?.isSigned ? "Fully executed" : "Pending signatures");

  doc.moveDown(1.5);
  doc.fontSize(9).fillColor("#9ca3af").text(
    `Generated ${new Date().toLocaleString("en-IN")} · Document version ${contract.agreement?.version || 1}`
  );

  doc.end();
  return doc;
};

module.exports = { streamAgreementPdf };
