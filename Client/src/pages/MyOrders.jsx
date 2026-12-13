import { useCallback, useEffect, useState } from "react";
import { getMyOrders } from "@/services/orderService";
import { getDemoStatus, hasPendingDemoVerification, payDemo } from "@/services/demoPaymentService";
import { useSelector } from "react-redux";
import { useLocation } from "react-router-dom";
import RequestActivity from "@/components/marketplace/RequestActivity";

const statusConfig = {
  delivered: { cls: "bg-emerald-100 text-emerald-800 border-emerald-200", bar: "#166534" },
  processing: { cls: "bg-blue-100 text-blue-800 border-blue-200", bar: "#2563eb" },
  cancelled: { cls: "bg-red-100 text-red-800 border-red-200", bar: "#dc2626" },
  pending: { cls: "bg-amber-100 text-amber-800 border-amber-200", bar: "#d97706" },
  demo_paid: { cls: "bg-violet-100 text-violet-800 border-violet-200", bar: "#7c3aed" },
};

export default function MyOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState("");
  const [paying, setPaying] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const { token } = useSelector((s) => s.auth);
  const { state } = useLocation();

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await getMyOrders(token);
      setOrders(data);
    } catch {
      setError("Unable to load your requests. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [token]);
  useEffect(() => { fetchOrders(); }, [fetchOrders]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => { getDemoStatus(token).then(({ data }) => setDemoEnabled(data.enabled)).catch(() => setDemoEnabled(false)); }, [token]);

  const handleDemo = async (orderId) => {
    setPaying(orderId);
    setPaymentMessage("");
    try {
      await payDemo({ kind: "marketplace", orderId }, token);
      await fetchOrders();
      setPaymentMessage("Test payment verified. No real money was transferred.");
    } catch (err) {
      setPaymentMessage(err.response?.data?.message || err.message || "Demo payment failed.");
    } finally { setPaying(null); }
  };

  if (loading || error) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-green-900">
      <p role={error ? "alert" : "status"}>{error || "Loading your requests…"}</p>
      {error && <button className="rounded-lg bg-green-800 px-4 py-2 text-white" onClick={fetchOrders}>Try again</button>}
    </div>
  );

  if (orders.length === 0) return (
    <div className="orders-page min-h-screen flex items-center justify-center p-6" style={{ background: "linear-gradient(135deg,#faf8f2,#e8dcc4)" }}>
      <div className="text-center ani-fadein">
        <div className="w-24 h-24 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-5">
          <svg viewBox="0 0 24 24" className="w-12 h-12 text-green-400" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
        </div>
        <p className="text-xl font-bold text-green-900 mb-2">No orders yet</p>
        <p className="text-green-500 text-sm">Saved requests will appear here.</p>
      </div>
    </div>
  );

  return (
    <div className="orders-page min-h-screen p-6" style={{ background: "linear-gradient(135deg,#faf8f2,#e8dcc4)" }}>
      <div className="max-w-2xl mx-auto">

        <div className="flex items-center gap-3 mb-8 ani-fadeup">
          <div className="w-12 h-12 rounded-2xl shadow-md flex items-center justify-center" style={{ background: "linear-gradient(135deg,#1F3D2B,#365942)" }}>
            <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="white" strokeWidth="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2" /></svg>
          </div>
          <div>
            <h1 className="text-2xl font-bold text-green-900">My Orders</h1>
            <p className="text-sm text-green-600">{orders.length} order{orders.length !== 1 ? "s" : ""} placed</p>
          </div>
        </div>

        {state?.submitted && <div role="status" className="mb-4 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-900">Request saved. Check the hold status below. No payment was taken and the request appears in the farmer’s inbox.</div>}
        <div className="mb-4 rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-900">{demoEnabled ? "Razorpay Test Mode only. No real money is transferred." : "Demo checkout is not configured."} Holds expire after 15 minutes, even after a test payment. Requests appear in the farmer’s inbox; previous payment records remain unverified.</div>
        {paymentMessage && <p role="status" className="mb-4 rounded-xl bg-white p-4 text-sm text-green-900">{paymentMessage}</p>}
        <div className="space-y-4">
          {orders.map((order, i) => {
            const cfg = statusConfig[order.status] || statusConfig.pending;
            const expiresAt = order.reservationExpiresAt && new Date(order.reservationExpiresAt);
            const validExpiry = expiresAt && !Number.isNaN(expiresAt.getTime());
            const held = validExpiry && expiresAt.getTime() > now;
            return (
              <div key={order._id} className={`bg-white rounded-2xl shadow-sm border border-green-100 overflow-hidden ani-fadeup stagger-${Math.min(i + 1, 5)} hover:shadow-md transition-shadow`}>
                <div className="h-1.5" style={{ background: `linear-gradient(90deg,${cfg.bar},#86efac)` }} />
                <div className="px-6 py-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <p className="text-xs text-gray-400 mb-1">Order ID</p>
                      <p className="font-mono font-bold text-gray-900 text-sm">{order._id.slice(-10).toUpperCase()}</p>
                    </div>
                    <div className="text-right flex items-center gap-3">
                      <p className="text-xs text-gray-400">{new Date(order.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
                      <span className={`text-xs font-bold px-3 py-1.5 rounded-full border ${cfg.cls}`}>
                        {order.status === "pending" ? "Unpaid request" : order.status === "demo_paid" ? "Demo paid · test only" : `${order.status} · unverified`}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2 mb-4">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between bg-green-50 rounded-xl px-4 py-3 border border-green-100">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-green-100 flex items-center justify-center">
                            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="#1F3D2B"><path d="M12 2C9 7 4 9 4 14a8 8 0 0016 0c0-5-5-7-8-12z" /></svg>
                          </div>
                          <div>
                           <p className="text-sm font-semibold text-gray-800">
  {item.name || item.crop?.name || "Unknown Crop"}
</p>
                            <p className="text-xs text-gray-400">Qty: {item.quantity} · ₹{item.price} each</p>
                          </div>
                        </div>
                        <p className="font-bold text-green-900">₹{item.quantity * item.price}</p>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between rounded-xl px-4 py-3" style={{ background: "linear-gradient(135deg,#1F3D2B,#365942)" }}>
                    <span className="text-sm font-bold text-white">Total</span>
                    <span className="text-lg font-black text-white">₹{order.totalAmount}</span>
                  </div>
                  <p className="mt-3 text-sm text-gray-600" role="status">
                    {!expiresAt ? "Older request: stock was not reserved." : !validExpiry
                      ? "Stock hold time unavailable; refresh and check availability." : held
                        ? `Stock held until ${expiresAt.toLocaleString("en-IN")}.`
                        : "Stock hold expired; availability is no longer guaranteed."}
                  </p>
                  <RequestActivity request={order} now={now} />
                  {order.status === "pending" && demoEnabled && (
                    <button type="button" disabled={Boolean(paying)} onClick={() => handleDemo(order._id)}
                      className="mt-3 w-full rounded-xl bg-violet-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:opacity-60">
                      {paying === order._id ? "Processing test payment…" : hasPendingDemoVerification({ kind: "marketplace", orderId: order._id }) ? "Retry demo verification" : expiresAt && !held ? "Check previous test payment" : "Pay with Razorpay Test Mode"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}