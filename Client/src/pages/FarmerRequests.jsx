import { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { ArrowRight, Clock3, Inbox, RefreshCw, Sprout } from "lucide-react";
import { Link } from "react-router-dom";
import API from "@/services/api";
import RequestActivity from "@/components/marketplace/RequestActivity";
import "./farmer.css";
import "./farmerRequests.css";

const money = (amount) => `₹${Number(amount).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export default function FarmerRequests() {
  const { token } = useSelector((state) => state.auth);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await API.get("/api/orders/farmer/requests", { headers: { Authorization: `Bearer ${token}` } });
      setRequests(data);
    } catch {
      setError("We couldn’t load your requests. Please try again.");
    } finally { setLoading(false); }
  }, [token]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10000);
    return () => window.clearInterval(timer);
  }, []);

  return <main className="farmer-page request-page">
    <div className="farmer-page-heading"><div><div className="farmer-kicker"><span /> FROM THE MARKETPLACE</div><h1>Your request <em>inbox.</em></h1><p>See recent buyer interest in your listed crops, all in one place.</p></div>
      <button type="button" className="farmer-button farmer-button--dark" onClick={load} disabled={loading}><RefreshCw size={15} /> Refresh</button></div>
    <div className="request-intro"><div className="request-intro-icon"><Sprout size={24} /></div><div><strong>Interest, not a confirmed sale</strong><p>Requests hold stock for 15 minutes. Checkout uses test payments only; no real money changes hands. This inbox does not send email or push alerts.</p></div></div>
    {loading ? <div className="request-state" role="status"><span className="farmer-spinner" /> Loading requests…</div> : error ? <div className="request-state" role="alert"><p>{error}</p><button className="farmer-button farmer-button--purple" onClick={load}>Try again</button></div> : requests.length === 0 ?
      <div className="request-empty"><span><Inbox size={30} strokeWidth={1.5} /></span><h2>A little quiet for now.</h2><p>New requests for your crops will appear here. Older requests made before the inbox was added are not included.</p><Link to="/farmer/add-crop" className="farmer-button farmer-button--dark">List a crop <ArrowRight size={15} /></Link></div> :
      <div className="request-list"><div className="request-list-title"><div><span className="farmer-overline">YOUR LATEST ACTIVITY</span><h2>Recent requests</h2></div><span>Showing up to 50</span></div>{requests.map((request) => {
        const expiry = request.reservationExpiresAt && new Date(request.reservationExpiresAt);
        const validExpiry = expiry && !Number.isNaN(expiry.getTime());
        const held = validExpiry && expiry.getTime() > now;
        return <article className="request-card" key={request._id}><div className="request-card-head"><div><span className="farmer-overline">REQUEST · {request._id.slice(-8).toUpperCase()}</span><p>{new Date(request.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p></div><span className={`request-status ${held ? "is-held" : "is-expired"}`}><Clock3 size={13} />{held ? "Stock held" : validExpiry ? "Hold expired" : "Hold unknown"}</span></div>
          <div className="request-items">{request.items.map((item, index) => <div className="request-item" key={`${item.name}-${index}`}><span className="request-item-icon"><Sprout size={18} /></span><div><strong>{item.name || "Crop"}</strong><small>{item.quantity} units · {money(item.price)} per unit</small></div><b>{money(item.quantity * item.price)}</b></div>)}</div>
          <div className="request-activity-wrap"><RequestActivity request={request} now={now} /></div>
          <div className="request-card-footer"><span>{held ? `Held until ${expiry.toLocaleString("en-IN")}` : validExpiry ? "Stock is available again, subject to other holds." : "Stock hold information is unavailable."}</span><span>{request.status === "demo_paid" ? "Test payment recorded" : request.status === "pending" ? "Unpaid request" : "Status unverified"}</span></div></article>;
      })}<p className="request-history-note">Older requests made before this inbox was added are not included.</p></div>}
  </main>;
}
