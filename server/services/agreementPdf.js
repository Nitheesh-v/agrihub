const path = require("path");
const PDFDocument = require("pdfkit");

const MARGIN = 42;
const fonts = path.join(__dirname, "../assets/fonts");
const value = (input) => input === undefined || input === null || input === "" ? "Not provided" : String(input);
const money = (input) => input === undefined || input === null || !Number.isFinite(Number(input))
  ? "Not provided" : `Rs. ${Number(input).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (input) => {
  if (!input || Number.isNaN(new Date(input).getTime())) return "Not provided";
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(input));
};

// Keep the document a view of saved contract data, not a source of new terms.
function agreementData(contract) {
  const farmer = contract.applicants?.find((applicant) => applicant.status === "approved")?.farmer;
  return {
    id: value(contract._id),
    company: { name: value(contract.company?.name), email: value(contract.company?.email) },
    farmer: { name: value(farmer?.name), email: value(farmer?.email) },
    crop: value(contract.cropName), quantity: value(contract.quantity), price: money(contract.price),
    total: money(contract.payment?.totalAmount), location: value(contract.location),
    createdAt: date(contract.createdAt), signedAt: date(contract.agreement?.signedAt),
    farmerSigned: contract.agreement?.farmerSigned === true,
    companySigned: contract.agreement?.companySigned === true,
    complete: contract.agreement?.isSigned === true,
    schedule: contract.paymentSchedule || [],
    insurance: contract.insurance,
    risk: contract.riskSharing,
    text: contract.agreement?.text || "No saved agreement text is available for this contract.",
    hasSavedText: Boolean(contract.agreement?.text),
  };
}

function createAgreementPdf(contract) {
  const data = agreementData(contract);
  const doc = new PDFDocument({ size: "A4", margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN }, info: { Title: "Contract Agreement", Author: "AgriHub" } });
  doc.registerFont("Regular", path.join(fonts, "DejaVuSans.ttf"));
  doc.registerFont("Bold", path.join(fonts, "DejaVuSans-Bold.ttf"));
  const width = doc.page.width - 2 * MARGIN;
  const bottom = () => doc.page.height - MARGIN;
  const ensure = (height) => { if (doc.y + height > bottom()) doc.addPage(); };
  const text = (content, options = {}) => doc.font("Regular").fontSize(10).fillColor("#111111").text(String(content), { width, lineGap: 3, ...options });
  const heading = (title) => {
    ensure(95);
    doc.moveDown(0.8).font("Bold").fontSize(16).fillColor("#000000").text(title, MARGIN, doc.y, { width });
    doc.moveDown(0.4);
    doc.save().lineWidth(0.7).dash(1, { space: 2 }).moveTo(MARGIN, doc.y).lineTo(MARGIN + width, doc.y).stroke("#333333").undash().restore();
    doc.moveDown(0.8);
  };
  const field = (label, content) => {
    ensure(34);
    doc.font("Bold").fontSize(10).fillColor("#111111").text(`${label}: `, MARGIN, doc.y, { continued: true, width });
    doc.font("Regular").text(value(content), { width, lineGap: 3 });
    doc.moveDown(0.35);
  };
  const partyColumns = (left, right) => {
    const gap = 24;
    const columnWidth = (width - gap) / 2;
    const lines = (party) => `${party.label}\n${party.name}\n${party.detail}`;
    doc.font("Regular").fontSize(10);
    const height = Math.max(...[left, right].map((party) => doc.heightOfString(lines(party), { width: columnWidth, lineGap: 5 })));
    if (height + 12 > bottom() - MARGIN) {
      for (const party of [left, right]) {
        field(party.label, party.name);
        field(party.detailLabel, party.detail);
      }
      return;
    }
    ensure(height + 12);
    const top = doc.y;
    [left, right].forEach((party, index) => {
      const x = MARGIN + index * (columnWidth + gap);
      doc.font("Bold").fontSize(10).fillColor("#111111").text(party.label, x, top, { width: columnWidth });
      doc.font("Regular").text(`${party.name}\n${party.detail}`, { width: columnWidth, lineGap: 5 });
    });
    doc.x = MARGIN;
    doc.y = top + height + 12;
  };
  const row = (cells, isHeader = false) => {
    const columns = [0.43, 0.15, 0.21, 0.21].map((part) => width * part);
    const font = isHeader ? "Bold" : "Regular";
    doc.font(font).fontSize(9);
    const height = Math.max(32, ...cells.map((cell, i) => doc.heightOfString(String(cell), { width: columns[i] - 12, lineGap: 2 }) + 16));
    // Exceptionally long values flow as labeled paragraphs instead of overflowing a page.
    if (height > bottom() - MARGIN) {
      ["Item description", "Qty.", "Unit price", "Total"].forEach((label, i) => field(label, cells[i]));
      return;
    }
    ensure(height + 2);
    const top = doc.y;
    let x = MARGIN;
    cells.forEach((cell, i) => {
      doc.rect(x, top, columns[i], height).fillAndStroke(isHeader ? "#000000" : "#f1f1f1", "#333333");
      doc.font(font).fontSize(9).fillColor(isHeader ? "#ffffff" : "#111111")
        .text(String(cell), x + 6, top + 8, { width: columns[i] - 12, lineGap: 2 });
      x += columns[i];
    });
    doc.fillColor("#111111");
    doc.x = MARGIN;
    doc.y = top + height;
  };

  // The supplied reference uses a bold title on a light grey band.
  doc.rect(0, 0, doc.page.width, 150).fill("#eeeeee");
  doc.fillColor("#000000").font("Bold").fontSize(36).text("CONTRACT", MARGIN, 29, { width });
  doc.text("AGREEMENT", MARGIN, 76, { width, align: "right" });
  doc.x = MARGIN;
  doc.y = 165;
  heading("Agreement");
  text("This document brings together the saved details of the contract between the following parties.");
  doc.moveDown();
  partyColumns(
    { label: "Farmer", name: data.farmer.name, detail: data.farmer.email, detailLabel: "Farmer email" },
    { label: "Company", name: data.company.name, detail: data.company.email, detailLabel: "Company email" },
  );
  field("Contract created", data.createdAt);
  field("Contract reference", data.id);

  heading("Transaction and Price");
  text("The following crop and pricing details are recorded for this contract.");
  doc.moveDown(0.7);
  row(["Item description", "Qty.", "Unit price", "Total"], true);
  row([data.crop, data.quantity, data.price, data.total]);
  doc.moveDown(0.8);
  field("Location", data.location);
  text("Payment figures are unverified and are not proof of payment.");

  doc.addPage();
  heading("Payment Schedule");
  if (data.schedule.length) {
    for (const stage of data.schedule) {
      field(value(stage.stage), `${money(stage.amount)} | Due: ${date(stage.dueDate)}`);
    }
  } else text("No payment schedule was provided.");

  heading("Risk Sharing and Insurance");
  if (data.risk?.enabled) {
    field("Risk sharing", `Farmer: ${value(data.risk.farmerPercentage)}% | Company: ${value(data.risk.companyPercentage)}%`);
  } else text("Risk sharing is not specified or not enabled in the recorded contract.");
  doc.moveDown(0.4);
  if (data.insurance?.provider) {
    field("Insurance provider", data.insurance.provider);
    field("Coverage", money(data.insurance.coverageAmount));
    field("Insurance status", data.insurance.status);
    text("Insurance details are declared by the company and have not been independently verified.");
  } else text("No insurance provider is recorded.");

  heading("Signatures");
  text("The statuses below reflect the in-app signing records, not handwritten signatures or identity verification.");
  doc.moveDown(0.7);
  partyColumns(
    { label: "Farmer", name: data.farmer.name, detail: data.farmerSigned ? "Signed in app" : "Pending", detailLabel: "Signing status" },
    { label: "Company", name: data.company.name, detail: data.companySigned ? "Signed in app" : "Pending", detailLabel: "Signing status" },
  );
  field("Agreement status", data.complete ? "Completed (as recorded)" : "Pending signatures");
  if (data.complete) field("Both signatures recorded", data.signedAt);

  // Show the stored text rather than silently replacing the terms of existing agreements.
  doc.addPage();
  heading("Saved Agreement Text");
  text("This is a formatted copy of the saved agreement text; decorative icons may be omitted. Its embedded signature or payment figures may be outdated; refer to the current status above. Payment figures are unverified.");
  if (data.hasSavedText) {
    // The attachment preserves every UTF-8 character, including legacy decorative icons.
    doc.file(Buffer.from(data.text, "utf8"), { name: "saved-agreement.txt", description: "Original saved agreement text" });
    text("The original text is also attached to this PDF as saved-agreement.txt.");
  }
  doc.moveDown();
  const formattedText = data.text
    .replace(/^(?:💰|📊|🌧️|📜|📅|✍️) /gmu, "")
    .replace(/^(Agreement Completed) ✅$/gmu, "$1")
    .replace(/^(Pending Signatures) ⏳$/gmu, "$1");
  text(formattedText, { lineGap: 2 });
  doc.end();
  return doc;
}

module.exports = { agreementData, createAgreementPdf };
