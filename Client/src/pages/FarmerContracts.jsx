import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { ArrowRight, BriefcaseBusiness, MapPin, RefreshCw, Search, Sprout } from "lucide-react";
import { getContracts, applyContract } from "@/services/contractService";
import { formatMoney, myApplication } from "@/utils/farmerContracts";
import "./farmer.css";
import "./farmerContracts.css";

export default function FarmerContracts() {
  const [contracts, setContracts] = useState([]);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(null);
  const inFlight = useRef(false);
  const { token, user } = useSelector((state) => state.auth);
  const load = useCallback(async () => {
    setLoading(true); setLoadError("");
    try { const { data } = await getContracts(token); setContracts(data); }
    catch { setLoadError("We couldn’t load available contracts. Please try again."); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => { load(); }, [load]);

  const apply = async (contract) => {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(contract._id); setNotice(null);
    try {
      await applyContract(contract._id, token);
      setContracts((current) => current.map((item) => item._id === contract._id ? { ...item, applicants: [{ farmer: user._id, status: "pending" }] } : item));
      setNotice({ type: "success", text: "Application submitted. Track updates in My contracts." });
    } catch (error) {
      setNotice({ type: "error", text: error.response?.data?.message || "We couldn’t submit your application. Please try again." });
    } finally { inFlight.current = false; setBusy(null); }
  };
  const query = search.trim().toLocaleLowerCase();
  const filtered = contracts.filter((contract) => {
    const applied = Boolean(myApplication(contract, user?._id));
    const searchable = [contract.cropName, contract.location, contract.company?.name].filter(Boolean).join(" ").toLocaleLowerCase();
    return (!query || searchable.includes(query)) && (filter === "all" || (filter === "applied" ? applied : !applied));
  });

  return <main className="farmer-page farmer-contracts-page">
    <div className="farmer-page-heading"><div><span className="farmer-kicker"><span /> FIND YOUR NEXT PARTNERSHIP</span><h1>Opportunities to <em>grow.</em></h1><p>Explore open contracts and apply to those that suit your farm.</p></div><Link to="/farmer/my-contracts" className="farmer-button farmer-button--dark">My contracts <ArrowRight size={15} /></Link></div>
    <div className="farmer-contract-intro"><BriefcaseBusiness size={22} /><div><strong>Find the right fit</strong><p>Only open opportunities appear here. After applying, follow approvals and review agreements in My contracts.</p></div></div>
    {notice && <div className={`farmer-alert farmer-alert--${notice.type}`} role={notice.type === "error" ? "alert" : "status"}>{notice.text}</div>}
    <div className="farmer-contract-toolbar"><div><span className="farmer-overline">OPEN OPPORTUNITIES</span><h2>Explore contracts</h2><p aria-live="polite">{loading ? "Loading…" : loadError ? "Contracts unavailable" : `${filtered.length} ${filtered.length === 1 ? "opportunity" : "opportunities"}`}</p></div><div className="farmer-contract-search"><Search size={16} /><input aria-label="Search contracts" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Crop, company or location" /></div><button type="button" className="farmer-contract-refresh" onClick={load} disabled={loading || busy !== null}><RefreshCw size={15} /> Refresh</button></div>
    <div className="farmer-contract-filters" aria-label="Application filters">{[["all", "All open"], ["new", "Not applied"], ["applied", "Applied"]].map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} className={filter === value ? "is-selected" : ""} onClick={() => setFilter(value)}>{label}</button>)}</div>
    {loading ? <div className="farmer-loading" role="status"><span className="farmer-spinner" /> Loading opportunities…</div> : loadError ? <div className="farmer-empty" role="alert"><p>{loadError}</p><button type="button" className="farmer-button farmer-button--dark" onClick={load}>Try again</button></div> : filtered.length === 0 ? <div className="farmer-empty"><div className="farmer-empty-art"><Sprout size={34} /></div><h3>{query || filter !== "all" ? "No matches just yet." : "New opportunities are growing."}</h3><p>{query || filter !== "all" ? "Try another search or filter." : "There are no open contracts right now. Check back later."}</p>{(query || filter !== "all") && <button type="button" className="farmer-button farmer-button--dark" onClick={() => { setSearch(""); setFilter("all"); }}>Clear filters</button>}</div> : <div className="farmer-opportunity-list">{filtered.map((contract) => {
      const application = myApplication(contract, user?._id);
      return <article className="farmer-opportunity" key={contract._id}><div className="farmer-opportunity-head"><span className="farmer-opportunity-icon"><Sprout size={22} /></span><div><span className="farmer-overline">OPEN OPPORTUNITY</span><h3>{contract.cropName || "Crop contract"}</h3><p>{contract.company?.name || "Company"}{contract.location && <> · <MapPin size={12} /> {contract.location}</>}</p></div><span className={`farmer-opportunity-status ${application ? "is-applied" : ""}`}>{application ? "Applied" : "Open"}</span></div><div className="farmer-opportunity-stats"><div><span>QUANTITY</span><strong>{contract.quantity ?? "—"} units</strong></div><div><span>PRICE / UNIT</span><strong>{formatMoney(contract.price)}</strong></div><div><span>CONTRACT VALUE</span><strong>{formatMoney(contract.payment?.totalAmount)}</strong></div></div><details className="farmer-contract-details farmer-opportunity-details"><summary>Review opportunity details</summary><div className="farmer-contract-detail-body"><p><strong>Company:</strong> {contract.company?.name || "Not specified"} · <strong>Location:</strong> {contract.location || "Not specified"}</p><p><strong>Funding schedule:</strong> {contract.paymentSchedule?.length ? contract.paymentSchedule.map((stage) => `${stage.stage}: ${formatMoney(stage.amount)}`).join(" · ") : "Not provided"}</p><p><strong>Risk sharing:</strong> {contract.riskSharing?.enabled ? `Farmer ${contract.riskSharing.farmerPercentage ?? "—"}% · Company ${contract.riskSharing.companyPercentage ?? "—"}%` : "Not provided"}</p><p><strong>Insurance:</strong> {contract.insurance?.provider ? `${contract.insurance.provider} · ${formatMoney(contract.insurance.coverageAmount)} coverage` : "Not provided"}</p><p>The saved agreement is available to the selected farmer after approval. Demo payments do not transfer real money.</p></div></details><div className="farmer-opportunity-bottom"><span>{application ? "Your application is on record." : "Review the details before applying."}</span><button type="button" className="farmer-button farmer-button--purple" disabled={Boolean(application) || busy !== null} onClick={() => apply(contract)}>{busy === contract._id ? "Applying…" : application ? "Applied" : "Apply now"}</button></div></article>;
    })}</div>}
  </main>;
}
