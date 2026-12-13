import { createElement, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowRight, Check, ClipboardList, Clock3, Leaf, MapPin, Package, Plus, ShieldCheck, Sprout, Wheat } from "lucide-react";
import { getFarmerContracts, markReadyForSale } from "@/services/contractService";
import { getMyCrops } from "@/services/cropService";
import farmImage from "@/assets/farm-editorial.jpg";
import "./farmer.css";

const money = (amount) => amount !== null && amount !== undefined && amount !== "" && Number.isFinite(Number(amount)) ? `₹${Number(amount).toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : "—";
const isApproved = (contract, userId) => Boolean(userId) && contract.applicants?.some((applicant) =>
  String(applicant.farmer?._id || applicant.farmer) === String(userId) && applicant.status === "approved"
);

export default function FarmerDashboard() {
  const { token, user } = useSelector((state) => state.auth);
  const [contracts, setContracts] = useState([]);
  const [crops, setCrops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.allSettled([getFarmerContracts(token), getMyCrops(token)]).then(([contractsResult, cropsResult]) => {
      if (!active) return;
      const problems = [];
      if (contractsResult.status === "fulfilled") setContracts(contractsResult.value.data);
      else problems.push("contracts");
      if (cropsResult.status === "fulfilled") setCrops(cropsResult.value.data);
      else problems.push("crop listings");
      setErrors(problems);
      setLoading(false);
    });
    return () => { active = false; };
  }, [token]);

  const approved = contracts.filter((contract) => isApproved(contract, user?._id));
  const activeCount = approved.filter((contract) => contract.status === "active").length;
  const funded = approved.reduce((sum, contract) => sum + (Number(contract.demo?.fundedPaise) || 0), 0) / 100;
  const totalRecorded = approved.reduce((sum, contract) => sum + (contract.paymentHistory || []).reduce((total, item) => total + (Number(item.amount) || 0), 0), 0);
  const legacyAdvance = approved.reduce((sum, contract) => sum + (Number(contract.payment?.advancePaid) || 0), 0);
  const legacyRemaining = approved.reduce((sum, contract) => sum + (Number(contract.payment?.remainingAmount) || 0), 0);
  const hasLegacyAmounts = approved.some((contract) => contract.payment?.advancePaid != null || contract.payment?.remainingAmount != null);
  const contractUnavailable = errors.includes("contracts");
  const cropUnavailable = errors.includes("crop listings");

  const handleReady = async (contractId) => {
    setBusyId(contractId);
    setNotice(null);
    try {
      await markReadyForSale(contractId, token);
      setContracts((current) => current.map((contract) => contract._id === contractId ? { ...contract, readyForSale: true } : contract));
      setNotice({ type: "success", text: "Your crop has been marked ready for sale." });
    } catch (error) {
      setNotice({ type: "error", text: error.response?.data?.message || "We couldn’t update this contract. Please try again." });
    } finally { setBusyId(null); }
  };

  const stats = [
    { label: "Crop listings", value: cropUnavailable ? "—" : crops.length, icon: Sprout, hint: "Your marketplace crops", tone: "sand" },
    { label: "Applications", value: contractUnavailable ? "—" : contracts.length, icon: ClipboardList, hint: "Contracts you applied for", tone: "green" },
    { label: "Active contracts", value: contractUnavailable ? "—" : activeCount, icon: Wheat, hint: "Agreements in progress", tone: "purple" },
    { label: "Demo funded", value: contractUnavailable ? "—" : money(funded), icon: ShieldCheck, hint: "Test payments only", tone: "neutral" },
  ];

  return <main className="farmer-page farmer-dashboard">
    <div className="farmer-page-heading"><div><span className="farmer-kicker"><span /> YOUR FARMER WORKSPACE</span><h1>Your farm, <em>moving forward.</em></h1><p>Everything you’re growing, all in one place.</p></div><span className="farmer-heading-note"><span /> MADE FOR GROWTH</span></div>

    <section className="farmer-hero" aria-label="Welcome">
      <div className="farmer-hero-copy"><span className="farmer-hero-eyebrow"><Leaf size={14} /> A LITTLE PROGRESS, EVERY DAY</span><h2>Good to see you,<br /><em>{user?.name?.trim().split(/\s+/)[0] || "farmer"}.</em></h2><p>From the first seed to your next opportunity, we’re here for every step.</p><div className="farmer-hero-actions"><Link className="farmer-button farmer-button--sand" to="/farmer/add-crop"><Plus size={16} /> List a crop</Link><Link className="farmer-button farmer-button--ghost" to="/farmer/contracts">Explore contracts <ArrowRight size={16} /></Link></div></div>
      <div className="farmer-hero-image" style={{ backgroundImage: `linear-gradient(90deg, #1f3d2b 0%, transparent 45%), url(${farmImage})` }} aria-hidden="true"><span>GROWING TOGETHER <ArrowDownRight size={15} /></span></div>
      <div className="farmer-hero-index">01 / YOUR OVERVIEW</div>
    </section>

    <div className="farmer-section-heading farmer-overview-heading"><div><span className="farmer-overline">THE BIG PICTURE</span><h2>Your overview <span>.</span></h2></div><span className="farmer-caption">A snapshot of your activity</span></div>
    <section className="farmer-stat-grid" aria-label="Farming overview" aria-busy={loading}>{stats.map(({ label, value, icon: Icon, hint, tone }) => <article key={label} className={`farmer-stat farmer-stat--${tone}`}><div className="farmer-stat-top"><span className="farmer-stat-icon">{createElement(Icon, { size: 18, strokeWidth: 1.7 })}</span><ArrowDownRight size={16} className="farmer-stat-arrow" /></div><span className="farmer-stat-value">{loading ? "—" : value}</span><h3>{label}</h3><p>{hint}</p></article>)}</section>

    {errors.length > 0 && <div className="farmer-alert farmer-alert--error" role="alert">We couldn’t load your {errors.join(" and ")}. <button type="button" onClick={() => window.location.reload()}>Try again</button></div>}
    {notice && <div className={`farmer-alert farmer-alert--${notice.type}`} role={notice.type === "error" ? "alert" : "status"}>{notice.text}</div>}

    <div className="farmer-dashboard-grid"><section className="farmer-panel farmer-contract-panel"><div className="farmer-panel-head"><div><span className="farmer-overline">YOUR PARTNERSHIPS</span><h2>Approved contracts</h2><p>Keep an eye on your latest agreements.</p></div><Link className="farmer-text-link" to="/farmer/my-contracts">View all <ArrowRight size={15} /></Link></div>
      {loading ? <div className="farmer-loading" role="status"><span className="farmer-spinner" /> Loading your contracts…</div> : contractUnavailable ? <div className="farmer-empty farmer-empty--compact"><p>Contract details are unavailable right now.</p></div> : approved.length === 0 ? <div className="farmer-empty"><div className="farmer-empty-art"><Sprout size={35} strokeWidth={1.2} /><span>✳</span></div><h3>Good things take root.</h3><p>You don’t have an approved contract yet. Explore opportunities that are right for your farm.</p><Link to="/farmer/contracts" className="farmer-button farmer-button--dark">Explore contracts <ArrowRight size={15} /></Link></div> : <div className="farmer-contract-list">{approved.map((contract) => <article className="farmer-contract" key={contract._id}><div className="farmer-contract-head"><div className="farmer-contract-icon"><Wheat size={21} /></div><div className="farmer-contract-title"><h3>{contract.cropName || "Crop contract"}</h3><p>{contract.company?.name || "Company"} <span>·</span> {contract.quantity ?? "—"} units</p></div><span className="farmer-badge">{contract.status === "active" ? "Active" : contract.status === "completed" ? "Completed" : contract.status === "failed" ? "Failed" : "Approved"}</span></div><div className="farmer-contract-values"><div><span>CONTRACT VALUE</span><strong>{contract.payment?.totalAmount == null ? "—" : money(contract.payment.totalAmount)}</strong></div><div><span>DEMO FUNDED</span><strong>{money((Number(contract.demo?.fundedPaise) || 0) / 100)}</strong></div><div><span>DEMO REMAINING</span><strong>{contract.payment?.totalAmount == null ? "—" : money(contract.demo?.final?.payment ? 0 : Math.max(Number(contract.payment.totalAmount) - (Number(contract.demo?.fundedPaise) || 0) / 100, 0))}</strong></div></div>{contract.paymentSchedule?.length > 0 && <div className="farmer-stages">{contract.paymentSchedule.map((stage) => <div key={stage._id}><span>{stage.stage}</span><span>{money(stage.amount)} · {contract.demo?.stages?.some((paid) => String(paid.stageId) === String(stage._id)) ? "Demo paid" : "Demo pending"}</span></div>)}</div>}<div className="farmer-contract-bottom">{contract.readyForSale ? <span className="farmer-ready"><Check size={15} /> Ready for sale</span> : <button type="button" className="farmer-ready-button" disabled={busyId !== null || contract.status !== "active" || !contract.agreement?.isSigned} onClick={() => handleReady(contract._id)}>{busyId === contract._id ? "Updating…" : "Mark ready for sale"}</button>}<Link to="/farmer/my-contracts">Agreement details <ArrowRight size={14} /></Link></div>{!contract.readyForSale && (contract.status !== "active" || !contract.agreement?.isSigned) && <p className="farmer-contract-hint">{!contract.agreement?.isSigned ? "Both parties must sign before marking the crop ready." : "Only active contracts can be marked ready for sale."}</p>}</article>)}</div>}
    </section>

    <aside className="farmer-aside"><section className="farmer-panel farmer-listings-panel"><div className="farmer-panel-head"><div><span className="farmer-overline">FROM YOUR FARM</span><h2>Your crop listings</h2></div><Link to="/farmer/crops" className="farmer-icon-link" aria-label="Manage crops"><ArrowRight size={19} /></Link></div>{loading ? <div className="farmer-loading" role="status"><span className="farmer-spinner" /> Loading crops…</div> : cropUnavailable ? <p className="farmer-aside-empty">Crop listings are unavailable right now.</p> : crops.length === 0 ? <div className="farmer-aside-empty"><div className="farmer-aside-art"><Package size={25} strokeWidth={1.5} /></div><strong>Nothing listed yet</strong><p>Make your first crop discoverable in the marketplace.</p><Link to="/farmer/add-crop">List your first crop <ArrowRight size={14} /></Link></div> : <div className="farmer-crop-list">{crops.slice(0, 4).map((crop) => <div className="farmer-crop-row" key={crop._id}><span className="farmer-crop-icon"><Sprout size={18} /></span><div><strong>{crop.name || "Crop"}</strong><small><MapPin size={11} /> {crop.location || "Location not set"}</small></div><span className="farmer-crop-price">{crop.price == null ? "—" : money(crop.price)}<small>/ unit</small></span></div>)}{crops.length > 4 && <p className="farmer-more-note">Showing 4 of {crops.length} listings.</p>}</div>}</section>
      <section className="farmer-tip-card"><div className="farmer-tip-top"><span><Leaf size={17} /></span><span>THE SMALL PRINT</span></div><h3>Growing with<br /><em>transparency.</em></h3><p>Razorpay checkout is Test Mode only when configured. Past payment records are unverified, and marketplace requests hold stock for 15 minutes and appear in the farmer’s inbox; no push alerts are sent.</p><div className="farmer-tip-bottom"><Clock3 size={14} /> {contractUnavailable || loading ? "Recorded payment history unavailable" : `${money(totalRecorded)} in unverified historical records`}</div>{!contractUnavailable && !loading && hasLegacyAmounts && <p className="farmer-legacy-amounts">Recorded advance: {money(legacyAdvance)} · Recorded remaining: {money(legacyRemaining)} (unverified)</p>}</section>
    </aside></div>
  </main>;
}
