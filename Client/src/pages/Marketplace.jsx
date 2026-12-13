import { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Leaf, MapPin, RefreshCw, Search, ShoppingBasket, ShoppingCart, Sprout } from "lucide-react";
import { getCrops } from "@/services/cropService";
import { addToCart } from "@/redux/slices/cartSlice";
import { validListingPrice } from "@/utils/cartReview";
import { readPendingRequest } from "@/utils/pendingRequest";
import { filterListings, getLocations } from "@/utils/marketplaceFilters";
import "./workspace.css";
import "./buyer.css";
import "./marketplaceFilters.css";


export default function Marketplace() {
  const [crops, setCrops] = useState([]);
  const [added, setAdded] = useState("");
  const [search, setSearch] = useState("");
  const [location, setLocation] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sort, setSort] = useState("featured");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const dispatch = useDispatch();
  const userId = useSelector((state) => state.auth.user?._id || state.auth.user?.id);
  const pendingRequest = (() => { try { return readPendingRequest(window.sessionStorage, userId); } catch { return null; } })();
  const cartItems = useSelector((state) => state.cart.items);
  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  const loadCrops = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await getCrops();
      setCrops(data);
    } catch {
      setError("We couldn’t load the marketplace. Please try again.");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { loadCrops(); }, [loadCrops]);

  const locations = useMemo(() => getLocations(crops), [crops]);
  const query = search.trim().toLocaleLowerCase();
  const hasFilters = Boolean(query || location || availableOnly || sort !== "featured");
  const filtered = useMemo(() => filterListings(crops, { query, location, availableOnly, sort }),
    [crops, query, location, availableOnly, sort]);

  const clearFilters = () => { setSearch(""); setLocation(""); setAvailableOnly(false); setSort("featured"); };
  const handleAdd = (crop) => {
    dispatch(addToCart({ crop: { _id: crop._id, name: crop.name, price: Number(crop.price), quantity: crop.quantity, location: crop.location }, quantity: 1 }));
    setAdded(crop._id);
    window.setTimeout(() => setAdded((current) => current === crop._id ? "" : current), 1800);
  };

  return <div className="ws-page market-page">
    <div className="ws-heading"><div><div className="ws-eyebrow"><span /> THE MARKETPLACE</div><h1>Fresh possibilities <em>start here.</em></h1><p>Explore the produce listed by our farming community.</p></div><Link to="/buyer/cart" className="ws-button ws-button--light"><ShoppingCart size={16} /> View cart {cartCount > 0 && <span className="ws-button-count">{cartCount}</span>} <ArrowRight size={15} /></Link></div>
    {pendingRequest && <div role="status" className="buyer-notice buyer-notice--warning">A request needs a safe retry before adding more items. <Link to="/buyer/cart">Review in cart →</Link></div>}
    <div className="market-banner"><div><span>FROM THE GROUND UP</span><h2>A little closer to<br /><em>where it grows.</em></h2><p>Discover produce, save your favourites to your cart, and explore at your own pace.</p></div><div className="market-banner-art"><Sprout size={150} strokeWidth={0.75} /><span>GROWING CONNECTIONS, NATURALLY</span></div></div>
    <div className="market-toolbar"><div><h2>Explore crops</h2><p aria-live="polite">{loading ? "Finding fresh listings…" : error ? "Listings unavailable" : `${filtered.length} ${filtered.length === 1 ? "listing" : "listings"} to explore`}</p></div><div className="market-search"><Search size={17} /><input aria-label="Search crops or locations" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search crop or location" /></div></div>
    <div className="market-filters" aria-label="Marketplace filters">
      <label>Location<select aria-label="Location" value={location} onChange={(event) => setLocation(event.target.value)}><option value="">All locations</option>{location && !locations.some(([key]) => key === location) && <option value={location}>{location} (not in current listings)</option>}{locations.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label>Sort by<select aria-label="Sort by" value={sort} onChange={(event) => setSort(event.target.value)}><option value="featured">Listed order</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label>
      <label className="market-available-filter"><input type="checkbox" checked={availableOnly} onChange={(event) => setAvailableOnly(event.target.checked)} /> Available only</label>
      <div className="market-filter-actions"><button type="button" onClick={loadCrops} disabled={loading}><RefreshCw size={15} /> Refresh listings</button>{hasFilters && <button type="button" onClick={clearFilters}>Clear filters</button>}</div>
    </div>
    {error ? <div className="ws-empty" role="alert"><span className="ws-empty-icon"><Leaf size={29} /></span><h3>Something went wrong</h3><p>{error}</p><button type="button" className="ws-button ws-button--light" onClick={loadCrops}>Try again</button></div> : loading ? <div className="ws-loading" role="status"><span className="ws-spinner" /> Loading listings…</div> : filtered.length === 0 ? <div className="ws-empty"><span className="ws-empty-icon"><ShoppingBasket size={30} strokeWidth={1.5} /></span><h3>{hasFilters ? "Nothing found just yet" : "A fresh start awaits"}</h3><p>{hasFilters ? "Try changing your search or filters." : "There aren’t any crop listings to explore right now."}</p>{hasFilters && <button type="button" className="ws-button ws-button--light" onClick={clearFilters}>Clear filters</button>}</div> : <div className="market-grid">{filtered.map((crop, index) => {
      const available = Number.isSafeInteger(crop.quantity) && crop.quantity > 0 && validListingPrice(crop.price);
      const inCart = cartItems.find((item) => item.crop._id === crop._id);
      const priceChanged = inCart && Number(inCart.crop.price) !== Number(crop.price);
      const atLimit = inCart && inCart.quantity >= crop.quantity;
      return <article className="market-card" key={crop._id} style={{ animationDelay: `${Math.min(index, 6) * 0.05}s` }}><div className={`market-card-visual tone-${index % 3}`}><div className="market-card-pattern" /><span className="market-crop-mark"><Sprout size={55} strokeWidth={1.05} /></span><span className={`market-availability${available ? "" : " unavailable"}`}><span />{available ? "Available" : "Unavailable"}</span><span className="market-visual-index">AGRIHUB / PRODUCE</span></div><div className="market-card-content"><div className="market-card-top"><div><span className="market-label">FARMER LISTING</span><h3>{crop.name || "Crop listing"}</h3></div><span className="market-card-leaf"><Leaf size={16} /></span></div><p className="market-location"><MapPin size={14} /> {crop.location || "Location not specified"}</p><div className="market-card-meta"><div><span>PRICE / UNIT</span><strong>₹{crop.price ?? "—"}</strong></div><div><span>AVAILABLE</span><strong>{crop.quantity ?? "—"} <small>units</small></strong></div></div><button type="button" className={`market-add${added === crop._id ? " added" : ""}`} disabled={Boolean(pendingRequest) || !available || priceChanged || atLimit || (!inCart && cartItems.length >= 50)} onClick={() => handleAdd(crop)}>{pendingRequest ? "Resolve pending request" : !inCart && cartItems.length >= 50 ? "50 listing limit reached" : priceChanged ? "Review price in cart" : atLimit ? "Available quantity in cart" : added === crop._id ? <><Check size={16} /> Added to cart</> : <>Add to cart <ArrowRight size={16} /></>}</button></div></article>;
    })}</div>}
    <div className="ws-footnote"><Leaf size={15} /><span>Availability can change; refresh listings for the latest view. Saving a request holds stock for 15 minutes. Requests appear in the farmer’s inbox; checkout is for demo payments only.</span></div>
  </div>;
}
