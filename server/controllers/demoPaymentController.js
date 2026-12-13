const crypto = require("crypto");
const Order = require("../models/Order");
const Contract = require("../models/Contract");
const DemoPayment = require("../models/DemoPayment");
const gateway = require("../services/demoGateway");

const validId = (id) => typeof id === "string" && /^[a-f0-9]{24}$/i.test(id);
const paise = (amount) => {
  const value = Math.round(amount * 100);
  return Number.isFinite(amount) && Number.isSafeInteger(value) && value > 0 && Math.abs(amount * 100 - value) < 0.000001 ? value : null;
};
const error = (status, message) => Object.assign(new Error(message), { status });
const fail = (res, err) => res.status(err.status || 500).json({ message: err.status ? err.message : "Unable to process demo payment. Please retry." });
const same = (a, b) => a && b && String(a) === String(b);

exports.getDemoStatus = (_req, res) => {
  // 1. A signed-in user requests availability. 2. Check test-only settings. 3. Return no secret keys.
  const { enabled } = gateway.getDemoConfig();
  return res.json({ enabled, mode: "test" });
};

// Derive every checkout amount and target from server-side records.
const resolveTarget = async (user, body) => {
  const { kind, orderId, contractId, stageId } = body;
  if (kind === "marketplace") {
    if (user.role !== "buyer" || !validId(orderId)) throw error(400, "A valid buyer order is required.");
    const order = await Order.findOne({ _id: orderId, user: user._id });
    if (!order) throw error(404, "Order not found.");
    if (order.status !== "pending") throw error(409, "This request is not awaiting demo payment.");
    const amountPaise = paise(order.totalAmount);
    if (!amountPaise || amountPaise < 100) throw error(409, "The order amount is not valid for demo checkout.");
    return { kind, payer: user._id, order: order._id, targetKey: `order:${order._id}`, amountPaise, reservationExpiresAt: order.reservationExpiresAt };
  }
  if (!["contract-stage", "contract-final"].includes(kind) || user.role !== "company" || !validId(contractId)) {
    throw error(400, "A valid company contract is required.");
  }
  const contract = await Contract.findOne({ _id: contractId, company: user._id });
  if (!contract) throw error(404, "Contract not found.");
  if (contract.status !== "active" || !contract.agreement?.isSigned) throw error(409, "Both parties must sign before demo payments.");
  const total = paise(contract.payment?.totalAmount);
  const funded = contract.demo?.fundedPaise || 0;
  if (!total || !Number.isSafeInteger(funded) || funded < 0 || funded > total || contract.demo?.final?.payment) {
    throw error(409, "This contract is not available for demo payment.");
  }
  if (kind === "contract-stage") {
    if (!validId(stageId)) throw error(400, "A valid stage is required.");
    const stage = contract.paymentSchedule.id(stageId);
    if (!stage) throw error(404, "Stage not found.");
    if (contract.demo?.stages?.some((item) => same(item.stageId, stageId))) throw error(409, "This stage already has a demo payment.");
    const amountPaise = paise(stage.amount);
    if (!amountPaise || amountPaise < 100 || amountPaise > total - funded) throw error(409, "The stage amount is not valid for demo checkout.");
    return { kind, payer: user._id, contract: contract._id, stageId: stage._id, targetKey: `stage:${contract._id}:${stage._id}`, amountPaise };
  }
  // Legacy contracts can contain zero-value stages, which cannot go through checkout.
  const stages = contract.paymentSchedule || [];
  if (!contract.readyForSale || stages.some((stage) => stage.amount !== 0 && !contract.demo?.stages?.some((paid) => same(paid.stageId, stage._id)))) {
    throw error(409, "Mark the crop ready and complete all demo stages first.");
  }
  const amountPaise = total - funded;
  if (amountPaise < 100) throw error(409, "There is no remaining amount available for demo checkout.");
  return { kind, payer: user._id, contract: contract._id, targetKey: `final:${contract._id}`, amountPaise };
};

const publicCheckout = (record, keyId) => ({
  demoPaymentId: record._id, gatewayOrderId: record.gatewayOrderId,
  amount: record.amountPaise, currency: "INR", keyId, mode: "test",
});

// The key is derived only from the authenticated role and validated identifiers.
const targetKeyFor = (user, { kind, orderId, contractId, stageId }) => {
  if (kind === "marketplace" && user.role === "buyer" && validId(orderId)) return `order:${orderId.toLowerCase()}`;
  if (kind === "contract-stage" && user.role === "company" && validId(contractId) && validId(stageId)) return `stage:${contractId.toLowerCase()}:${stageId.toLowerCase()}`;
  if (kind === "contract-final" && user.role === "company" && validId(contractId)) return `final:${contractId.toLowerCase()}`;
  throw error(400, "A valid demo payment target is required.");
};

// Never create a replacement gateway order when an earlier outcome is unknown.
const recoverCheckout = async (record) => {
  const lastUpdate = new Date(record.updatedAt || record.createdAt).getTime();
  if (!Number.isFinite(lastUpdate) || Date.now() - lastUpdate < 120000) {
    throw error(409, "A demo checkout is being prepared. Please retry in a few minutes.");
  }
  let result;
  const receipt = `demo_${record._id}`;
  try { result = await gateway.findOrdersByReceipt(receipt); }
  catch { throw error(502, "Unable to check the earlier test checkout. Retry later; do not pay again."); }
  if (!Array.isArray(result.items) || result.items.length >= 100 || (Number.isFinite(result.count) && result.count > result.items.length)) {
    throw error(502, "Unable to check the earlier test checkout completely. Retry later; do not pay again.");
  }
  const matches = result.items.filter((order) => order.receipt === receipt);
  if (matches.length !== 1 || !matches[0].id || matches[0].amount !== record.amountPaise || matches[0].currency !== "INR") {
    throw error(409, "The earlier test checkout needs manual review. Do not create another payment.");
  }
  const recovered = await DemoPayment.findOneAndUpdate({ _id: record._id, status: { $in: ["creating", "failed"] } },
    { $set: { status: "ready", gatewayOrderId: matches[0].id } }, { new: true });
  if (recovered) return recovered;
  const latest = await DemoPayment.findOne({ _id: record._id, payer: record.payer });
  if (latest?.status === "ready" && latest.gatewayOrderId === matches[0].id) return latest;
  throw error(409, "The earlier test checkout needs review. Do not pay again.");
};

const reconcileCapture = async (record) => {
  let result;
  try { result = await gateway.listOrderPayments(record.gatewayOrderId); }
  catch { throw error(502, "Unable to check the existing test checkout. Retry later; do not pay again."); }
  if (!Array.isArray(result.items)) throw error(502, "Unable to check the existing test checkout. Retry later; do not pay again.");
  const captured = result.items.filter((payment) => payment.status === "captured");
  if (captured.length) {
    const payment = captured[0];
    if (captured.length !== 1 || !payment.id || payment.order_id !== record.gatewayOrderId || payment.amount !== record.amountPaise || payment.currency !== "INR") {
      throw error(409, "The existing test checkout needs review. Do not pay again.");
    }
    await recordCapture(record, payment.id);
    return true;
  }
  if (result.items.some((payment) => payment.status === "authorized")) {
    throw error(409, "The test payment is awaiting capture. Retry later; do not pay again.");
  }
  return false;
};

exports.createDemoOrder = async (req, res) => {
  // 1. Read the requested demo target; payment amounts supplied by the frontend are ignored.
  const config = gateway.getDemoConfig();
  if (!config.enabled) return res.status(503).json({ message: "Enable Razorpay test mode with test keys to use demo payments." });
  try {
    // 2. Verify ownership and build a test-only gateway order from database amounts.
    const body = req.body || {};
    const targetKey = targetKeyFor(req.user, body);
    let record = await DemoPayment.findOne({ targetKey });
    if (record && !same(record.payer, req.user._id)) throw error(404, "Payment not found.");
    if (record?.status === "verified") return res.json({ reconciled: true, mode: "test" });
    if (record && ["creating", "failed"].includes(record.status)) record = await recoverCheckout(record);
    // Reconcile before checking whether the target is still pending: the first
    // attempt may have updated the order but failed before updating the ledger.
    if (record?.status === "ready" && await reconcileCapture(record)) {
      return res.json({ reconciled: true, mode: "test" });
    }
    const target = await resolveTarget(req.user, body);
    if (record?.status === "ready") {
      if (record.amountPaise !== target.amountPaise) throw error(409, "The amount changed; this demo checkout needs review.");
      if (target.reservationExpiresAt && target.reservationExpiresAt <= new Date()) {
        throw error(409, "The stock hold expired. Create a new request before starting another test checkout.");
      }
      return res.json(publicCheckout(record, config.keyId));
    }
    if (target.reservationExpiresAt && target.reservationExpiresAt <= new Date()) {
      throw error(409, "The stock hold expired. Create a new request before starting a test checkout.");
    }
    try { record = await DemoPayment.create(target); }
    catch (err) {
      if (err.code === 11000) throw error(409, "A demo checkout is already being prepared. Please retry shortly.");
      throw err;
    }
    try {
      const order = await gateway.createOrder({ amount: record.amountPaise, currency: "INR", receipt: `demo_${record._id}` });
      if (typeof order.id !== "string" || order.amount !== record.amountPaise || order.currency !== "INR") throw new Error("Invalid gateway order");
      record.gatewayOrderId = order.id;
      record.status = "ready";
      await record.save();
    } catch (err) {
      record.status = "failed";
      await record.save();
      throw error(502, "Test checkout outcome is uncertain. Retry later to check it; do not pay again.");
    }
    // 3. Return only the public test key and gateway order information.
    return res.status(201).json(publicCheckout(record, config.keyId));
  } catch (err) { return fail(res, err); }
};

const applyDemoPayment = async (record) => {
  if (record.kind === "marketplace") {
    const query = { _id: record.order, user: record.payer };
    const updated = await Order.findOneAndUpdate({ ...query, status: "pending" }, { $set: { status: "demo_paid", demoPayment: record._id } }, { new: true });
    if (updated || await Order.findOne({ ...query, status: "demo_paid", demoPayment: record._id })) return;
    throw error(409, "Demo payment was captured, but the order needs review. Do not pay again.");
  }
  const base = { _id: record.contract, company: record.payer, status: "active", "agreement.isSigned": true };
  if (record.kind === "contract-stage") {
    const updated = await Contract.findOneAndUpdate({
      ...base,
      "demo.stages.stageId": { $ne: record.stageId },
      "demo.final.payment": { $exists: false },
      paymentSchedule: { $elemMatch: { _id: record.stageId, amount: record.amountPaise / 100 } },
      $expr: { $lte: [{ $add: [{ $ifNull: ["$demo.fundedPaise", 0] }, record.amountPaise] }, { $round: [{ $multiply: ["$payment.totalAmount", 100] }, 0] }] },
    }, {
      $inc: { "demo.fundedPaise": record.amountPaise },
      $push: { "demo.stages": { stageId: record.stageId, amountPaise: record.amountPaise, payment: record._id, paidAt: new Date() } },
    }, { new: true });
    if (updated || await Contract.findOne({ _id: record.contract, company: record.payer, "demo.stages.payment": record._id })) return;
  } else {
    const contract = await Contract.findOne(base);
    const total = contract && paise(contract.payment?.totalAmount);
    const funded = contract?.demo?.fundedPaise || 0;
    // Recheck the same stage rule before recording the verified final test payment.
    if (contract && total && total - funded === record.amountPaise && contract.readyForSale &&
        contract.paymentSchedule.every((stage) => stage.amount === 0 || contract.demo?.stages?.some((paid) => same(paid.stageId, stage._id)))) {
      const fundedFilter = funded === 0 ? { $in: [0, null] } : funded;
      const updated = await Contract.findOneAndUpdate({ ...base, readyForSale: true, "demo.fundedPaise": fundedFilter, "demo.final.payment": { $exists: false } },
        { $set: { "demo.final": { amountPaise: record.amountPaise, payment: record._id, paidAt: new Date() } } }, { new: true });
      if (updated) return;
    }
    if (await Contract.findOne({ _id: record.contract, company: record.payer, "demo.final.payment": record._id })) return;
  }
  throw error(409, "Demo payment was captured, but the contract needs review. Do not pay again.");
};

const recordCapture = async (record, paymentId) => {
  await applyDemoPayment(record);
  const saved = await DemoPayment.updateOne({ _id: record._id, status: "ready" }, { $set: { status: "verified", gatewayPaymentId: paymentId } });
  if (saved.matchedCount === 0) {
    const latest = await DemoPayment.findOne({ _id: record._id, payer: record.payer });
    if (!latest || latest.status !== "verified" || latest.gatewayPaymentId !== paymentId) {
      throw error(409, "Demo payment needs review. Do not pay again.");
    }
  }
};

exports.verifyDemoPayment = async (req, res) => {
  // 1. Read the gateway response from the frontend; require a test-only configuration.
  const config = gateway.getDemoConfig();
  if (!config.enabled) return res.status(503).json({ message: "Demo payments are not configured." });
  const { demoPaymentId, razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {};
  if (!validId(demoPaymentId) || typeof orderId !== "string" || typeof paymentId !== "string" ||
      orderId.length > 100 || paymentId.length > 100 || typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) {
    return res.status(400).json({ message: "Invalid demo payment details." });
  }
  try {
    // 2. Bind the signature and captured Razorpay test payment to the stored owner, order and amount.
    const record = await DemoPayment.findOne({ _id: demoPaymentId, payer: req.user._id });
    if (!record || !record.gatewayOrderId || record.gatewayOrderId !== orderId) throw error(404, "Demo payment not found.");
    const expected = crypto.createHmac("sha256", config.keySecret).update(`${record.gatewayOrderId}|${paymentId}`).digest();
    if (!crypto.timingSafeEqual(expected, Buffer.from(signature, "hex"))) throw error(400, "Invalid demo payment signature.");
    if (record.status === "verified") {
      if (record.gatewayPaymentId !== paymentId) throw error(409, "A different payment was already recorded.");
      return res.json({ message: "Demo payment already verified.", mode: "test" });
    }
    if (record.status !== "ready") throw error(409, "Demo checkout is not ready for verification.");
    let payment;
    try { payment = await gateway.fetchPayment(paymentId); }
    catch { throw error(502, "Unable to check the test payment. Retry verification; do not pay again."); }
    if (payment.id !== paymentId || payment.order_id !== record.gatewayOrderId || payment.amount !== record.amountPaise ||
        payment.currency !== "INR" || payment.status !== "captured") {
      throw error(409, "Test payment is not captured or does not match. Retry verification; do not pay again.");
    }
    await recordCapture(record, paymentId);
    // 3. Return a demo-only result, never a real-money confirmation.
    return res.json({ message: "Demo payment verified. No real money was transferred.", mode: "test" });
  } catch (err) { return fail(res, err); }
};
