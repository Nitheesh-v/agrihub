import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, ClipboardList, Leaf, RefreshCw, Sprout } from "lucide-react";
import { getMyOrders } from "@/services/orderService";
import { getDemoStatus, hasPendingDemoVerification, payDemo } from "@/services/demoPaymentService";
import RequestActivity from "@/components/marketplace/RequestActivity";
import "./workspace.css";
import "./buyer.css";

const money = (value) => Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function MyOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [demoEnabled, setDemoEnabled] = useState(null);
  const [paymentMessage, setPaymentMessage] = useState(null);
  const [paying, setPaying] = useState(null);
  const inFlight = useRef(false);
  const [now, setNow] = useState(() => Date.now());
  const { token } = useSelector((s) => s.auth);
  const { state } = useLocation();

  const fetchOrders = useCallback(async () => {
    setLoading(true); setError("");
    try { const { data } = await getMyOrders(token); setOrders(data); }
    catch { setError("Unable to load your requests. Please try again."); }
    finally { setLoading(false); }
  }, [token]);
  const fetchDemoStatus = useCallback(async () => {
    try { const { data } = await getDemoStatus(token); setDemoEnabled(data.enabled); }
    catch { setDemoEnabled(null); }
  }, [token]);
  useEffect(() => { fetchOrders(); fetchDemoStatus(); }, [fetchOrders, fetchDemoStatus]);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 10000); return () => window.clearInterval(timer); }, []);
  const refresh = () => { fetchOrders(); fetchDemoStatus(); };

  const handleDemo = async (orderId) => {
    if (inFlight.current) return;
    inFlight.current = true; setPaying(orderId); setPaymentMessage(null);
    try {
      await payDemo({ kind: "marketplace", orderId }, token);
      setPaymentMessage({ text: "Test payment verified. No real money was transferred.", error: false });
      await fetchOrders();
    } catch (err) { setPaymentMessage({ text: err.response?.data?.message || err.message || "Demo payment failed.", error: true }); }
    finally { inFlight.current = false; setPaying(null); }
  };

  return <div className="ws-page buyer-page">
    <div className="ws-heading"><div><div className="ws-eyebrow"><span /> YOUR ACTIVITY</div><h1>Every request, <em>in one place.</em></h1><p>Keep an eye on your saved requests, temporary holds, and test payments.</p></div><Link to="/buyer/marketplace" className="ws-button ws-button--light"><Sprout size={16} /> Explore crops <ArrowRight size={15} /></Link></div>
    {state?.submitted && <div role="status" className="buyer-notice buyer-notice--success"><strong>Request saved.</strong> Check the hold status below. No payment was taken when it was saved; the request appears in the farmer’s inbox.</div>}
    <div className="buyer-notice buyer-notice--info"><strong>{demoEnabled === null ? "Test checkout availability could not be confirmed." : demoEnabled ? "Razorpay Test Mode only." : "Test checkout is not configured or is disabled."}</strong> No real money is transferred. Holds expire after 15 minutes even after a test payment; historical payment and delivery statuses are unverified.</div>
    {paymentMessage && <p role={paymentMessage.error ? "alert" : "status"} className={`buyer-notice buyer-notice--${paymentMessage.error ? "error" : "success"}`}>{paymentMessage.text}</p>}
    <div className="buyer-section-head"><div><span className="buyer-kicker">SAVED REQUESTS</span><h2>My Orders</h2><p>{loading ? "Loading your requests…" : error ? "Requests unavailable" : `${orders.length} ${orders.length === 1 ? "request" : "requests"}`}</p></div><button type="button" className="buyer-text-button" onClick={refresh} disabled={loading || Boolean(paying)}><RefreshCw size={15} /> Refresh</button></div>
    {loading ? <div className="ws-loading" role="status"><span className="ws-spinner" /> Loading your requests…</div> : error ? <div className="ws-empty" role="alert"><span className="ws-empty-icon"><ClipboardList size={28} /></span><h3>Couldn’t load requests</h3><p>{error}</p><button className="ws-button ws-button--light" onClick={refresh}>Try again</button></div> : orders.length === 0 ? <div className="ws-empty buyer-empty"><span className="ws-empty-icon"><ClipboardList size={29} /></span><h3>No requests just yet</h3><p>When you save a request, you’ll find its details here.</p><Link to="/buyer/marketplace" className="ws-button ws-button--dark">Explore crops <ArrowRight size={15} /></Link></div> : <div className="buyer-order-list">{orders.map((order) => {
      const expiry = order.reservationExpiresAt ? new Date(order.reservationExpiresAt) : null;
      const validExpiry = expiry && !Number.isNaN(expiry.getTime());
      const held = validExpiry && expiry.getTime() > now;
      const created = order.createdAt && new Date(order.createdAt);
      const validCreated = created && !Number.isNaN(created.getTime());
      const label = order.status === "pending" ? "Unpaid request" : order.status === "demo_paid" ? "Demo paid · test only" : `${order.status || "Unknown"} · unverified`;
      const target = { kind: "marketplace", orderId: order._id };
      return <article key={order._id} className="buyer-order-card"><div className="buyer-order-top"><div><span className="buyer-kicker">REQUEST · {String(order._id).slice(-10).toUpperCase()}</span><h3>{validCreated ? created.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Date unavailable"}</h3></div><span className={`buyer-order-badge ${order.status === "demo_paid" ? "is-demo" : ""}`}>{label}</span></div>
        <div className="buyer-order-items">{(order.items || []).map((item, index) => <div className="buyer-order-line" key={item._id || index}><span className="buyer-order-icon"><Leaf size={18} /></span><div><strong>{item.name || item.crop?.name || "Unknown crop"}</strong><small>{item.quantity} units · ₹{money(item.price)} each</small></div><b>₹{money(item.quantity * item.price)}</b></div>)}</div>
        <div className="buyer-order-total"><span>Request total</span><strong>₹{money(order.totalAmount)}</strong></div>
        <p className={`buyer-hold ${held ? "is-held" : ""}`}>{!expiry ? "Older request: stock was not reserved." : !validExpiry ? "Stock hold time unavailable; refresh and check availability." : held ? `Stock held until ${expiry.toLocaleString("en-IN")}.` : "Stock hold expired; availability is no longer guaranteed."}</p>
        <RequestActivity request={order} now={now} />
        {order.status === "pending" && demoEnabled && Number(order.totalAmount) < 1 && !hasPendingDemoVerification(target) && <p className="buyer-muted">Test checkout requires a request total of at least ₹1.</p>}
        {order.status === "pending" && demoEnabled && (Number(order.totalAmount) >= 1 || hasPendingDemoVerification(target)) && <button type="button" disabled={Boolean(paying)} onClick={() => handleDemo(order._id)} className="buyer-button buyer-button--purple buyer-submit">{paying === order._id ? "Processing test payment…" : hasPendingDemoVerification(target) ? "Retry demo verification" : !held ? "Check previous test payment" : "Pay with Razorpay Test Mode"}</button>}
      </article>;
    })}</div>}
  </div>;
}
