import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Leaf, Minus, Plus, RefreshCw, ShieldCheck, ShoppingBasket, Trash2 } from "lucide-react";
import { acceptListing, clearCart, decreaseQty, increaseQty, removeFromCart, restoreCart } from "@/redux/slices/cartSlice";
import { getCrops } from "@/services/cropService";
import { createOrder } from "@/services/orderService";
import { reviewCartItem, validListingPrice } from "@/utils/cartReview";
import { clearPendingRequest, readPendingRequest, savePendingRequest } from "@/utils/pendingRequest";
import "./workspace.css";
import "./buyer.css";

const money = (value) => Number(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function Cart() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { token, user } = useSelector((state) => state.auth);
  const userId = user?._id || user?.id;
  const items = useSelector((state) => state.cart.items);
  const [pending, setPending] = useState(() => { try { return readPendingRequest(window.sessionStorage, userId); } catch { return null; } });
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    setLoading(true); setLoadError("");
    try { const { data } = await getCrops(); setListings(data); }
    catch { setLoadError("We couldn’t check current listings. Refresh to review your cart."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const sendRequest = async (request, recovery = true) => {
    if (inFlight.current) return;
    inFlight.current = true; setSubmitting(true); setError("");
    try {
      await createOrder({ items: request.items, requestId: request.requestId }, token);
      clearPendingRequest(window.sessionStorage, userId);
      setPending(null); dispatch(clearCart());
      navigate("/buyer/orders", { state: { submitted: true } });
    } catch (err) {
      const status = err.response?.status;
      // A 409 on a retry may race an earlier attempt that is still committing.
      // Keep its id until the buyer explicitly resolves the uncertainty.
      if (status === 400 || (status === 409 && !recovery)) {
        clearPendingRequest(window.sessionStorage, userId);
        setPending(null);
        dispatch(restoreCart(request.cart));
        setError(err.response?.data?.message || "This request could not be saved. Review your cart and try again.");
        refresh();
      } else {
        setError(`${err.response?.data?.message || "We couldn’t confirm whether the request was saved."} Retry this same request before submitting another. You can also check My orders.`);
      }
    } finally { inFlight.current = false; setSubmitting(false); }
  };

  const handleOrder = () => {
    if (inFlight.current || loading || loadError || !items.length || items.length > 50 || reviews.some((review) => review.issue)) return;
    try {
      if (!window.crypto?.randomUUID) throw new Error("A secure browser connection is required to submit a request.");
      const request = { requestId: window.crypto.randomUUID(), items: items.map((item) => ({ crop: item.crop._id, quantity: item.quantity, expectedPrice: item.crop.price })), cart: items };
      savePendingRequest(window.sessionStorage, userId, request);
      setPending(request);
      sendRequest(request, false);
    } catch (err) { setError(err.message || "Unable to safely save the request."); }
  };
  const discardPending = () => {
    if (!window.confirm("Only discard after checking My orders. The earlier request may still have been saved; starting another could create a duplicate. Discard this retry?") ) return;
    clearPendingRequest(window.sessionStorage, userId);
    dispatch(restoreCart(pending.cart)); setPending(null); setError(""); refresh();
  };
  const reviews = items.map((item) => reviewCartItem(item, listings));
  const total = items.reduce((sum, item) => sum + item.crop.price * item.quantity, 0);
  const disabled = submitting || loading || Boolean(loadError) || Boolean(pending);

  return <div className="ws-page buyer-page">
    <div className="ws-heading"><div><div className="ws-eyebrow"><span /> YOUR BASKET</div><h1>Thoughtfully picked, <em>ready to review.</em></h1><p>Check your selections before saving an unpaid request. Your basket is saved for this browser tab and cleared when you sign out.</p></div><Link to="/buyer/marketplace" className="ws-button ws-button--light"><ArrowLeft size={15} /> Continue exploring</Link></div>
    {pending && <section className="buyer-notice buyer-notice--warning" role="status"><strong>Confirm your previous request</strong><p>Its response may have been interrupted. Retry the same request safely, even after refreshing this tab. Do not submit another request until it is resolved.</p><button className="buyer-button buyer-button--purple" type="button" disabled={submitting} onClick={() => sendRequest(pending)}>{submitting ? "Checking request…" : "Retry same request"}</button> <Link to="/buyer/orders">Check my orders →</Link> <button type="button" className="buyer-text-button" disabled={submitting} onClick={discardPending}>Discard retry…</button></section>}
    {error && <div role="alert" className="buyer-notice buyer-notice--error">{error}</div>}
    {!items.length && !pending ? <div className="ws-empty buyer-empty"><span className="ws-empty-icon"><ShoppingBasket size={30} /></span><h3>Your basket is waiting</h3><p>Explore farmer listings and add something that catches your eye.</p><Link to="/buyer/marketplace" className="ws-button ws-button--dark">Explore crops <ArrowRight size={15} /></Link></div> : items.length > 0 && <div className="buyer-cart-layout">
      <section aria-label="Cart items"><div className="buyer-section-head"><div><span className="buyer-kicker">YOUR SELECTION</span><h2>{items.length} {items.length === 1 ? "listing" : "listings"}</h2></div><button type="button" className="buyer-text-button" onClick={refresh} disabled={loading || submitting}><RefreshCw size={15} /> Refresh listings</button></div>
        {loading ? <p role="status" className="buyer-muted">Checking latest listings…</p> : loadError && <div className="buyer-notice buyer-notice--error" role="alert">{loadError} <button type="button" onClick={refresh}>Try again</button></div>}
        <div className="buyer-list">{items.map((item, index) => { const { listing, issue } = reviews[index]; const changed = listing && validListingPrice(listing.price) && Number(listing.price) !== Number(item.crop.price); return <article className="buyer-cart-item" key={item.crop._id}>
          <div className="buyer-item-main"><span className="buyer-item-icon"><Leaf size={25} /></span><div><h3>{item.crop.name}</h3><p>{item.crop.location || "Location not specified"} · ₹{money(item.crop.price)} / unit</p></div><button type="button" className="buyer-remove" disabled={Boolean(pending) || submitting} aria-label={`Remove ${item.crop.name}`} onClick={() => dispatch(removeFromCart(item.crop._id))}><Trash2 size={17} /></button></div>
          {!loading && !loadError && issue && <div className="buyer-item-warning" role="status">{issue}{changed && <button type="button" disabled={Boolean(pending) || submitting} onClick={() => dispatch(acceptListing(listing))}>Accept new price</button>}</div>}
          {!loading && !loadError && listing && !issue && <p className="buyer-stock">{listing.quantity} units available at last refresh</p>}
          <div className="buyer-item-bottom"><div className="buyer-stepper"><button type="button" aria-label={`Decrease ${item.crop.name} quantity`} disabled={Boolean(pending) || submitting || item.quantity <= 1} onClick={() => dispatch(decreaseQty(item.crop._id))}><Minus size={15} /></button><span aria-label={`${item.crop.name} quantity`}>{item.quantity}</span><button type="button" aria-label={`Increase ${item.crop.name} quantity`} disabled={disabled || !listing || !Number.isSafeInteger(listing.quantity) || item.quantity >= listing.quantity || item.quantity >= 1000000} onClick={() => dispatch(increaseQty({ id: item.crop._id, max: listing.quantity }))}><Plus size={15} /></button></div><strong>₹{money(item.crop.price * item.quantity)}</strong></div>
        </article>; })}</div>
      </section>
      <aside className="buyer-summary"><span className="buyer-kicker">BEFORE YOU CONTINUE</span><h2>Request summary</h2><div className="buyer-summary-lines">{items.map((item) => <div key={item.crop._id}><span>{item.crop.name} × {item.quantity}</span><strong>₹{money(item.crop.price * item.quantity)}</strong></div>)}</div><div className="buyer-summary-total"><span>Estimated total</span><strong>₹{money(total)}</strong></div><p className="buyer-summary-note"><ShieldCheck size={18} /> Stock and prices are checked again when you save. A successful request holds stock for 15 minutes and appears in the farmer’s inbox.</p><p className="buyer-summary-disclaimer">This is not a confirmed sale. Razorpay Test Mode is optional and transfers no real money.</p>{items.length > 50 && <p role="alert">A request can contain up to 50 listings.</p>}<button type="button" className="buyer-button buyer-button--dark buyer-submit" onClick={handleOrder} disabled={disabled || reviews.some((review) => review.issue) || items.length > 50}>{submitting ? "Saving request…" : "Save unpaid request"} <ArrowRight size={16} /></button></aside>
    </div>}
  </div>;
}
