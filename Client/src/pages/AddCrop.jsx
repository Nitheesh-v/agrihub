import { useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, CircleHelp, IndianRupee, Leaf, MapPin, Package, ShieldCheck, Sprout } from "lucide-react";
import { createCrop } from "@/services/cropService";
import "./farmer.css";

const emptyForm = { name: "", price: "", quantity: "", location: "" };

export default function AddCrop() {
  const { token } = useSelector((state) => state.auth);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);

  const update = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setSuccess(false);
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting.current) return;
    const price = Number(form.price);
    const quantity = Number(form.quantity);
    if (!form.name.trim() || !form.location.trim() || !Number.isFinite(price) || price <= 0 ||
        !Number.isSafeInteger(Math.round(price * 100)) || Math.abs(price * 100 - Math.round(price * 100)) > 0.000001 ||
        !Number.isSafeInteger(quantity) || quantity < 1 || !Number.isSafeInteger(Math.round(price * 100) * quantity)) {
      setError("Enter a crop name and location, a valid price with up to two decimal places, and a positive whole-number quantity.");
      return;
    }
    submitting.current = true;
    setLoading(true);
    setError("");
    try {
      await createCrop({ name: form.name.trim(), price, quantity, location: form.location.trim() }, token);
      setForm(emptyForm);
      setSuccess(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "We couldn’t list your crop. Please try again.");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return <main className="farmer-page crop-page">
    <Link to="/farmer/dashboard" className="crop-back"><ArrowLeft size={15} /> Back to overview</Link>
    <div className="farmer-page-heading crop-page-heading"><div><span className="farmer-kicker"><span /> FROM YOUR FARM TO THE MARKET</span><h1>Let your harvest <em>be seen.</em></h1><p>Share what you grow. We’ll help make it discoverable.</p></div><span className="farmer-heading-note"><span /> GROW SOMETHING GOOD</span></div>
    {success && <div className="farmer-alert farmer-alert--success" role="status"><CheckCircle2 size={18} /> Your crop has been listed. It can now appear in the marketplace. <Link to="/farmer/dashboard">View overview <ArrowRight size={14} /></Link></div>}
    {error && <div className="farmer-alert farmer-alert--error" role="alert">{error}</div>}
    <div className="crop-layout"><section className="crop-form-card"><div className="crop-card-head"><span className="crop-card-number">01</span><div><span className="farmer-overline">THE ESSENTIALS</span><h2>Tell us about your crop</h2><p>A few details are all it takes to create your listing.</p></div></div>
      <form onSubmit={handleSubmit} className="crop-form"><div className="crop-field crop-field--full"><label htmlFor="crop-name">Crop name <span>*</span></label><p>What are you growing?</p><div className="crop-input-wrap"><Sprout size={18} /><input id="crop-name" name="name" type="text" value={form.name} onChange={update} placeholder="e.g. Rice, wheat, tomatoes" required maxLength={100} /></div></div>
      <div className="crop-field"><label htmlFor="crop-price">Price per unit <span>*</span></label><p>Set your price in rupees.</p><div className="crop-input-wrap"><IndianRupee size={18} /><input id="crop-price" name="price" type="number" inputMode="decimal" value={form.price} onChange={update} placeholder="e.g. 40.00" min="0.01" step="0.01" required /></div></div>
      <div className="crop-field"><label htmlFor="crop-quantity">Available quantity <span>*</span></label><p>Enter the number of units.</p><div className="crop-input-wrap"><Package size={18} /><input id="crop-quantity" name="quantity" type="number" inputMode="numeric" value={form.quantity} onChange={update} placeholder="e.g. 200" min="1" step="1" required /></div></div>
      <div className="crop-field crop-field--full"><label htmlFor="crop-location">Location <span>*</span></label><p>Help buyers know where your crop is listed.</p><div className="crop-input-wrap"><MapPin size={18} /><input id="crop-location" name="location" type="text" value={form.location} onChange={update} placeholder="e.g. Coimbatore, Tamil Nadu" required maxLength={150} /></div></div>
      <div className="crop-submit-row"><p><ShieldCheck size={17} /> Please review your details before listing.</p><button type="submit" className="farmer-button farmer-button--purple" disabled={loading}>{loading ? <><span className="farmer-spinner" /> Listing crop…</> : <>Add to marketplace <ArrowRight size={16} /></>}</button></div></form>
    </section>
    <aside className="crop-preview-column"><div className="crop-preview-title"><div><span className="farmer-overline">A LITTLE SNEAK PEEK</span><h2>Your listing preview</h2></div><span>LIVE PREVIEW</span></div><div className="crop-preview-card"><div className="crop-preview-art"><div className="crop-preview-ring" /><span className="crop-preview-art-label"><span /> PREVIEW ONLY</span><Sprout size={78} strokeWidth={0.8} /><span className="crop-preview-art-bottom">GROWN WITH CARE / AGRIHUB</span></div><div className="crop-preview-body"><span className="farmer-overline">FARMER LISTING</span><div className="crop-preview-heading"><h3>{form.name.trim() || "Your crop name"}</h3><span><Leaf size={16} /></span></div><p><MapPin size={14} /> {form.location.trim() || "Your location"}</p><div className="crop-preview-data"><div><span>PRICE / UNIT</span><strong>{form.price ? `₹${form.price}` : "₹ —"}</strong></div><div><span>AVAILABLE</span><strong>{form.quantity || "—"} <small>units</small></strong></div></div><div className="crop-preview-footer">Your crop in the marketplace <ArrowRight size={15} /></div></div></div><div className="crop-tip"><span><CircleHelp size={18} /></span><div><strong>A note before you list</strong><p>Buyer requests temporarily hold stock for 15 minutes. See new requests in your inbox; there are no push alerts.</p></div></div></aside></div>
  </main>;
}
