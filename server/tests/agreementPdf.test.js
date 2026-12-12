const { test } = require("node:test");
const assert = require("node:assert/strict");
const { agreementData, createAgreementPdf } = require("../services/agreementPdf");

const contract = () => ({
  _id: "contract-1",
  company: { name: "Acme", email: "acme@example.com" },
  applicants: [
    { status: "rejected", farmer: { name: "Other" } },
    { status: "approved", farmer: { name: "Priya", email: "priya@example.com" } },
  ],
  cropName: "Rice", quantity: 10, price: 25, location: "Coimbatore",
  payment: { totalAmount: 250 },
  paymentSchedule: [{ stage: "sowing", amount: 100 }],
  agreement: { text: "Original agreed terms", farmerSigned: true, companySigned: false, isSigned: false },
});

const bufferPdf = (doc) => new Promise((resolve, reject) => {
  const chunks = [];
  doc.on("data", (chunk) => chunks.push(chunk));
  doc.on("end", () => resolve(Buffer.concat(chunks)));
  doc.on("error", reject);
});

test("agreement PDF uses the approved parties, saved terms and actual signing statuses", async () => {
  const source = contract();
  const data = agreementData(source);
  assert.equal(data.farmer.name, "Priya");
  assert.equal(data.company.name, "Acme");
  assert.equal(data.total, "Rs. 250.00");
  assert.equal(data.text, "Original agreed terms");
  assert.equal(data.farmerSigned, true);
  assert.equal(data.companySigned, false);
  assert.equal(data.complete, false);
  assert.equal(data.signedAt, "Not provided");
  const pdf = await bufferPdf(createAgreementPdf(source));
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.ok(pdf.length > 1000);
  assert.match(pdf.toString("latin1"), /saved-agreement\.txt/);
});

test("missing details and long content generate a document without inventing terms", async () => {
  const source = { cropName: "long crop ".repeat(500), agreement: { text: "Agreed term. ".repeat(2000) } };
  const data = agreementData(source);
  assert.equal(data.farmer.name, "Not provided");
  assert.equal(data.total, "Not provided");
  assert.equal(data.text, source.agreement.text);
  assert.equal(data.complete, false);
  const pdf = await bufferPdf(createAgreementPdf(source));
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.ok(pdf.length > 1000);
});
