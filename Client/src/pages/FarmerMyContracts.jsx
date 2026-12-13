import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, FileText, RefreshCw, Search, Sprout } from "lucide-react";
import { downloadAgreement, getFarmerContracts, markReadyForSale, signAgreement } from "@/services/contractService";
import { formatMoney, myApplication } from "@/utils/farmerContracts";
import "./farmer.css";
import "./farmerContracts.css";

export default function FarmerMyContracts() {
  const [contracts, setContracts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const inFlight = useRef(false);
  const { token, user } = useSelector((state) => state.auth);
  const load = useCallback(async () => {
    setLoading(true); setLoadError("");
    try { const { data } = await getFarmerContracts(token); setContracts(data); }
    catch { setLoadError("We couldn’t load your contracts. Please try again."); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => { load(); }, [load]);

  const sign = async (contract) => {
    if (inFlight.current || !window.confirm("Have you reviewed and agreed to the saved agreement terms?")) return;
    inFlight.current = true; setBusy(contract._id); setNotice(null);
    try {
      await signAgreement(contract._id, token);
      setContracts((current) => current.map((item) => item._id === contract._id ? { ...item, agreement: { ...item.agreement, farmerSigned: true } } : item));
      try { const { data } = await getFarmerContracts(token); setContracts(data); setNotice({ type: "success", text: "Your signature was recorded." }); }
      catch { setNotice({ type: "error", text: "Your signature was recorded, but we couldn’t refresh the agreement. Please refresh before taking further action." }); }
    } catch (error) { setNotice({ type: "error", text: error.response?.data?.message || "We couldn’t sign the agreement. Refresh its status before retrying." }); }
    finally { inFlight.current = false; setBusy(null); }
  };
  const ready = async (contract) => {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(contract._id); setNotice(null);
    try {
      await markReadyForSale(contract._id, token);
      setContracts((current) => current.map((item) => item._id === contract._id ? { ...item, readyForSale: true } : item));
      setNotice({ type: "success", text: "Crop marked ready for sale." });
    } catch (error) { setNotice({ type: "error", text: error.response?.data?.message || "We couldn’t update this contract. Please try again." }); }
    finally { inFlight.current = false; setBusy(null); }
  };
  const download = async (contract) => {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(contract._id); setNotice(null);
    try {
      const { data } = await downloadAgreement(contract._id, token);
      const url = URL.createObjectURL(data);
      const link = document.createElement("a"); link.href = url; link.download = "agreement.pdf"; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setNotice({ type: "error", text: "We couldn’t download the agreement. Please try again." }); }
    finally { inFlight.current = false; setBusy(null); }
  };
  const query = search.trim().toLocaleLowerCase();
  const entries = contracts.map((contract) => ({ contract, application: myApplication(contract, user?._id) }));
  const filtered = entries.filter(({ contract, application }) => {
    const searchable = [contract.cropName, contract.location, contract.company?.name].filter(Boolean).join(" ").toLocaleLowerCase();
    return (!query || searchable.includes(query)) && (filter === "all" || application?.status === filter);
  });
  const counts = { all: entries.length, pending: entries.filter((item) => item.application?.status === "pending").length, approved: entries.filter((item) => item.application?.status === "approved").length, rejected: entries.filter((item) => item.application?.status === "rejected").length };

  return <main className="farmer-page farmer-contracts-page">
    <div className="farmer-page-heading"><div><span className="farmer-kicker"><span /> YOUR PARTNERSHIPS</span><h1>Growing <em>together.</em></h1><p>Track applications, review agreements and manage active contracts.</p></div><Link to="/farmer/contracts" className="farmer-button farmer-button--dark">Explore contracts <ArrowRight size={15} /></Link></div>
    <div className="farmer-contract-intro"><FileText size={22} /><div><strong>Test payments, clearly marked</strong><p>Razorpay Test Mode does not transfer real money. Previous payment records remain unverified.</p></div></div>
    {notice && <div className={`farmer-alert farmer-alert--${notice.type}`} role={notice.type === "error" ? "alert" : "status"}>{notice.text}</div>}
    <div className="farmer-contract-toolbar"><div><span className="farmer-overline">YOUR APPLICATIONS</span><h2>My contracts</h2><p aria-live="polite">{loading ? "Loading…" : loadError ? "Contracts unavailable" : `${filtered.length} of ${entries.length} applications`}</p></div><div className="farmer-contract-search"><Search size={16} /><input aria-label="Search my contracts" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Crop, company or location" /></div><button type="button" className="farmer-contract-refresh" onClick={load} disabled={loading || busy !== null}><RefreshCw size={15} /> Refresh</button></div>
    <div className="farmer-contract-filters" aria-label="Application status filters">{[["all", "All"], ["pending", "Pending"], ["approved", "Approved"], ["rejected", "Not selected"]].map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} className={filter === value ? "is-selected" : ""} onClick={() => setFilter(value)}>{label} {loading || loadError ? "" : `(${counts[value]})`}</button>)}</div>
    {loading ? <div className="farmer-loading" role="status"><span className="farmer-spinner" /> Loading your contracts…</div> : loadError ? <div className="farmer-empty" role="alert"><p>{loadError}</p><button type="button" className="farmer-button farmer-button--dark" onClick={load}>Try again</button></div> : filtered.length === 0 ? <div className="farmer-empty"><div className="farmer-empty-art"><Sprout size={34} /></div><h3>{entries.length ? "No matching applications." : "Your next partnership starts here."}</h3><p>{entries.length ? "Try a different search or status." : "Explore open contracts and your applications will appear here."}</p>{entries.length ? <button type="button" className="farmer-button farmer-button--dark" onClick={() => { setFilter("all"); setSearch(""); }}>Clear filters</button> : <Link to="/farmer/contracts" className="farmer-button farmer-button--dark">Explore contracts <ArrowRight size={15} /></Link>}</div> : <div className="farmer-opportunity-list">{filtered.map(({ contract, application }) => {
      const approved = application?.status === "approved";
      const funded = (Number(contract.demo?.fundedPaise) || 0) / 100;
      const total = contract.payment?.totalAmount;
      const remaining = total == null ? null : contract.demo?.final?.payment ? 0 : Math.max(Number(total) - funded, 0);
      return <article className="farmer-opportunity" key={contract._id}><div className="farmer-opportunity-head"><span className="farmer-opportunity-icon"><FileText size={22} /></span><div><span className="farmer-overline">{contract.company?.name || "COMPANY"}</span><h3>{contract.cropName || "Crop contract"}</h3><p>{contract.quantity ?? "—"} units · {contract.location || "Location not specified"}</p></div><span className={`farmer-opportunity-status ${application?.status === "pending" ? "is-applied" : ""}`}>{application?.status === "rejected" ? "Not selected" : application?.status === "approved" ? "Approved" : application?.status === "pending" ? "Pending" : "Status unknown"}</span></div>
        <div className="farmer-opportunity-stats"><div><span>CONTRACT VALUE</span><strong>{formatMoney(total)}</strong></div><div><span>PRICE / UNIT</span><strong>{formatMoney(contract.price)}</strong></div><div><span>CONTRACT STATUS</span><strong>{contract.status || "Unknown"}</strong></div></div>
        {approved ? <details className="farmer-contract-details"><summary>Review contract details</summary><div className="farmer-contract-detail-body"><p><strong>Demo funded:</strong> {formatMoney(funded)} · <strong>Demo remaining:</strong> {formatMoney(remaining)} (test only)</p>
          {contract.paymentSchedule?.length > 0 && <div className="farmer-contract-stages"><strong>Funding stages · test mode</strong>{contract.paymentSchedule.map((stage) => <p key={stage._id}>{stage.stage}: {formatMoney(stage.amount)} · {contract.demo?.stages?.some((paid) => String(paid.stageId) === String(stage._id)) ? "Demo paid" : "Demo pending"}</p>)}</div>}
          {contract.agreement?.text ? <div className="farmer-agreement"><h4>Saved agreement</h4><p>Read the full terms before signing. The PDF contains the saved agreement.</p><pre>{contract.agreement.text}</pre><p>Farmer: {contract.agreement.farmerSigned ? "Signed" : "Not signed"} · Company: {contract.agreement.companySigned ? "Signed" : "Not signed"}</p><div className="farmer-contract-actions">{!contract.agreement.farmerSigned && <button type="button" className="farmer-button farmer-button--purple" disabled={busy !== null || !["approved", "active"].includes(contract.status)} onClick={() => sign(contract)}>{busy === contract._id ? "Working…" : "Sign agreement"}</button>}<button type="button" className="farmer-button farmer-contract-secondary" disabled={busy !== null} onClick={() => download(contract)}>Download PDF</button></div></div> : <p>Agreement terms are not available yet.</p>}
          <div className="farmer-contract-ready">{contract.readyForSale ? <span><CheckCircle2 size={16} /> Ready for sale</span> : <><button type="button" className="farmer-button farmer-contract-secondary" disabled={busy !== null || contract.status !== "active" || !contract.agreement?.isSigned} onClick={() => ready(contract)}>Mark ready for sale</button>{(contract.status !== "active" || !contract.agreement?.isSigned) && <p>Both parties must sign before the crop can be marked ready.</p>}</>}</div>
        </div></details> : <p className="farmer-contract-hint">{application?.status === "rejected" ? "The company selected another applicant." : application?.status === "pending" ? "Waiting for the company to review your application." : "Application details are unavailable."}</p>}
      </article>;
    })}</div>}
  </main>;
}
