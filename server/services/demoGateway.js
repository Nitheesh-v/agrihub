const Razorpay = require("razorpay");

// Live keys are never accepted by this demo-only integration.
const getDemoConfig = () => {
  const keyId = process.env.RAZORPAY_KEY_ID || "";
  const keySecret = process.env.RAZORPAY_SECRET || "";
  const enabled = process.env.DEMO_PAYMENTS_ENABLED !== "false" && /^rzp_test_[a-z0-9]+$/i.test(keyId) && Boolean(keySecret);
  return { enabled, keyId, keySecret };
};

const client = () => {
  const { enabled, keyId, keySecret } = getDemoConfig();
  if (!enabled) throw new Error("Demo payments are not configured.");
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

exports.getDemoConfig = getDemoConfig;
exports.createOrder = (options) => client().orders.create(options);
exports.findOrdersByReceipt = (receipt) => client().orders.all({ receipt, count: 100 });
exports.fetchPayment = (id) => client().payments.fetch(id);
exports.listOrderPayments = (orderId) => client().orders.fetchPayments(orderId);
