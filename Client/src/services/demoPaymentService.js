import API from "./api";

const auth = (token) => ({ headers: { Authorization: `Bearer ${token}` } });
const storageKey = (target) => `agrihub-demo:${target.kind}:${target.orderId || target.contractId}:${target.stageId || ""}`;

export const getDemoStatus = (token) => API.get("/api/payment/demo-status", auth(token));
export const hasPendingDemoVerification = (target) => {
  try { return Boolean(sessionStorage.getItem(storageKey(target))); }
  catch { return false; }
};

const verify = async (target, payload, token) => {
  await API.post("/api/payment/demo/verify", payload, auth(token));
  try { sessionStorage.removeItem(storageKey(target)); } catch { /* Storage is optional. */ }
};

const loadCheckout = () => new Promise((resolve, reject) => {
  if (window.Razorpay) return resolve();
  const script = document.createElement("script");
  script.src = "https://checkout.razorpay.com/v1/checkout.js";
  script.onload = resolve;
  script.onerror = () => { script.remove(); reject(new Error("Unable to load Razorpay test checkout.")); };
  document.body.appendChild(script);
});

export const payDemo = async (target, token) => {
  // Retry verification first instead of asking the user to pay twice.
  let pending;
  try { pending = JSON.parse(sessionStorage.getItem(storageKey(target)) || "null"); } catch { pending = null; }
  if (pending) return verify(target, pending, token);

  const { data } = await API.post("/api/payment/demo/create", target, auth(token));
  if (data.reconciled) return;
  await loadCheckout();
  return new Promise((resolve, reject) => {
    let completed = false;
    const checkout = new window.Razorpay({
      key: data.keyId,
      amount: data.amount,
      currency: data.currency,
      order_id: data.gatewayOrderId,
      name: "AgriHub Demo",
      description: "Test payment only — no real money",
      handler: async (response) => {
        completed = true;
        const payload = { demoPaymentId: data.demoPaymentId, ...response };
        try { sessionStorage.setItem(storageKey(target), JSON.stringify(payload)); } catch { /* Verification can still proceed. */ }
        try { await verify(target, payload, token); resolve(); }
        catch (err) { reject(err); }
      },
      modal: { ondismiss: () => { if (!completed) reject(new Error("Demo checkout closed. Check the order status before trying again.")); } },
    });
    checkout.on("payment.failed", () => { if (!completed) reject(new Error("Test payment failed. You may try again.")); });
    checkout.open();
  });
};
