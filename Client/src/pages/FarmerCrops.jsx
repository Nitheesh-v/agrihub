import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { ArrowRight, Edit3, Package, Plus, RefreshCw, Sprout, Trash2 } from "lucide-react";
import { deleteCrop, getMyCrops, updateCrop } from "@/services/cropService";
import "./farmer.css";
import "./farmerCrops.css";

const toForm = (crop) => ({ name: crop.name || "", location: crop.location || "", price: String(crop.price ?? ""), quantity: String(crop.quantity ?? "") });
const money = (value) => Number.isFinite(Number(value)) ? `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : "—";

export default function FarmerCrops() {
  const { token } = useSelector((state) => state.auth);
  const [crops, setCrops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const load = useCallback(async () => {
    setLoading(true);
    try { const { data } = await getMyCrops(token); setCrops(data); setNotice(null); }
    catch { setNotice({ type: "error", text: "We couldn’t load your crop listings. Please try again." }); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => { load(); }, [load]);

  const beginEdit = (crop) => { setEditing(crop._id); setForm(toForm(crop)); setNotice(null); };
  const save = async (event) => {
    event.preventDefault();
    if (inFlight.current) return;
    const price = Number(form.price), quantity = Number(form.quantity);
    if (!form.name.trim() || !form.location.trim() || !Number.isFinite(price) || price <= 0 ||
        !Number.isSafeInteger(Math.round(price * 100)) || Math.round(price * 100) < 1 ||
        Math.abs(price * 100 - Math.round(price * 100)) > 0.000001 || !Number.isSafeInteger(quantity) || quantity < 0 ||
        !Number.isSafeInteger(Math.round(price * 100) * quantity)) {
      setNotice({ type: "error", text: "Enter a name, location, valid price, and a non-negative whole-number total." });
      return;
    }
    inFlight.current = true; setBusy(true); setNotice(null);
    try {
      const { data } = await updateCrop(editing, { name: form.name.trim(), location: form.location.trim(), price, quantity }, token);
      setCrops((current) => current.map((crop) => crop._id === editing ? data : crop));
      setEditing(null); setForm(null);
      setNotice({ type: "success", text: "Listing updated. Existing requests keep their saved details." });
    } catch (error) { setNotice({ type: "error", text: error.response?.data?.message || "We couldn’t update your listing. Please try again." }); }
    finally { inFlight.current = false; setBusy(false); }
  };
  const remove = async (crop) => {
    if (inFlight.current || !window.confirm(`Remove ${crop.name || "this crop"} from the marketplace? Past requests will remain in history.`)) return;
    inFlight.current = true; setBusy(true); setNotice(null);
    try {
      await deleteCrop(crop._id, token);
      setCrops((current) => current.filter((item) => item._id !== crop._id));
      if (editing === crop._id) { setEditing(null); setForm(null); }
      setNotice({ type: "success", text: "Listing removed from the marketplace." });
    } catch (error) { setNotice({ type: "error", text: error.response?.data?.message || "We couldn’t remove your listing. Please try again." }); }
    finally { inFlight.current = false; setBusy(false); }
  };

  return <main className="farmer-page farmer-crops-page">
    <div className="farmer-page-heading"><div><span className="farmer-kicker"><span /> YOUR MARKETPLACE</span><h1>Your crops, <em>your way.</em></h1><p>Keep your listings up to date and see what is temporarily held.</p></div><Link to="/farmer/add-crop" className="farmer-button farmer-button--dark"><Plus size={16} /> List a crop</Link></div>
    <div className="farmer-crops-note"><Sprout size={20} /><p><strong>Stock at a glance.</strong> The total includes units held for buyer requests. Holds last 15 minutes; changes only affect new requests. Refresh for current availability.</p></div>
    {notice && <div className={`farmer-alert farmer-alert--${notice.type}`} role={notice.type === "error" ? "alert" : "status"}>{notice.text}{notice.type === "error" && <button type="button" onClick={load}>Refresh listings</button>}</div>}
    <div className="farmer-crops-heading"><div><span className="farmer-overline">YOUR LISTINGS</span><h2>Growing in the marketplace</h2></div><button type="button" className="farmer-crops-refresh" onClick={load} disabled={loading || busy}><RefreshCw size={15} /> Refresh</button></div>
    {loading ? <div className="farmer-loading" role="status"><span className="farmer-spinner" /> Loading your listings…</div> : notice?.type === "error" && crops.length === 0 ? <div className="farmer-empty"><p>Listings are unavailable right now.</p><button className="farmer-button farmer-button--dark" onClick={load}>Try again</button></div> : crops.length === 0 ? <div className="farmer-empty"><div className="farmer-empty-art"><Package size={34} /></div><h3>Let your first crop be seen.</h3><p>Your marketplace listings will appear here.</p><Link to="/farmer/add-crop" className="farmer-button farmer-button--dark">List a crop <ArrowRight size={15} /></Link></div> : <div className="farmer-crops-list">{crops.map((crop) => <article key={crop._id} className="farmer-crop-card"><div className="farmer-crop-card-head"><span className="farmer-crop-card-icon"><Sprout size={22} /></span><div><h3>{crop.name || "Crop"}</h3><p>{crop.location || "Location not set"} · {money(crop.price)} / unit</p></div><span className="farmer-crop-availability">{crop.availableQuantity ?? "—"} available</span></div>
      <div className="farmer-crop-counts"><div><span>TOTAL UNITS</span><strong>{crop.quantity ?? "—"}</strong></div><div><span>TEMPORARILY HELD</span><strong>{crop.heldQuantity ?? "—"}</strong></div><div><span>AVAILABLE</span><strong>{crop.availableQuantity ?? "—"}</strong></div></div>
      {editing === crop._id ? <form className="farmer-crop-edit" onSubmit={save}><label>Crop name<input required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label><label>Location<input required maxLength={150} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></label><label>Price per unit (₹)<input required type="number" min="0.01" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label><label>Total units<input required type="number" min="0" step="1" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></label><p>The total must cover current holds. Set it to zero to make the listing unavailable.</p><div className="farmer-crop-actions"><button type="submit" className="farmer-button farmer-button--purple" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button><button type="button" className="farmer-button farmer-crop-secondary" disabled={busy} onClick={() => { setEditing(null); setForm(null); }}>Cancel</button></div></form> : <div className="farmer-crop-actions"><button type="button" className="farmer-button farmer-crop-secondary" disabled={busy} onClick={() => beginEdit(crop)}><Edit3 size={15} /> Edit listing</button><button type="button" className="farmer-button farmer-crop-delete" disabled={busy || Boolean(crop.heldQuantity)} onClick={() => remove(crop)}><Trash2 size={15} /> Remove</button>{Boolean(crop.heldQuantity) && <span>Removal is available after active holds expire.</span>}</div>}
    </article>)}</div>}
  </main>;
}
