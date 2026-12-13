import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Leaf, MapPin, Search, ShoppingBasket, ShoppingCart, Sprout } from "lucide-react";
import { getCrops } from "@/services/cropService";
import { addToCart } from "@/redux/slices/cartSlice";
import "./workspace.css";

export default function Marketplace() {
  const [crops, setCrops] = useState([]);
  const [added, setAdded] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const dispatch = useDispatch();
  const cartCount = useSelector((state) => state.cart.items.reduce((sum, item) => sum + item.quantity, 0));

  useEffect(() => {
    let active = true;
    getCrops().then(({ data }) => { if (active) setCrops(data); }).catch(() => { if (active) setError("We couldn’t load the marketplace. Please refresh and try again."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const handleAdd = (crop) => {
    dispatch(addToCart({ crop: { _id: crop._id, name: crop.name, price: Number(crop.price), quantity: crop.quantity, location: crop.location }, quantity: 1 }));
    setAdded(crop._id);
    window.setTimeout(() => setAdded((current) => current === crop._id ? "" : current), 1800);
  };
  const query = search.trim().toLowerCase();
  const filtered = crops.filter((crop) => crop.name?.toLowerCase().includes(query) || crop.location?.toLowerCase().includes(query));

  return <div className="ws-page market-page">
    <div className="ws-heading"><div><div className="ws-eyebrow"><span /> THE MARKETPLACE</div><h1>Fresh possibilities <em>start here.</em></h1><p>Explore the produce listed by our farming community.</p></div><Link to="/buyer/cart" className="ws-button ws-button--light"><ShoppingCart size={16} /> View cart {cartCount > 0 && <span className="ws-button-count">{cartCount}</span>} <ArrowRight size={15} /></Link></div>
    <div className="market-banner"><div><span>FROM THE GROUND UP</span><h2>A little closer to<br /><em>where it grows.</em></h2><p>Discover produce, save your favourites to your cart, and explore at your own pace.</p></div><div className="market-banner-art"><Sprout size={150} strokeWidth={0.75} /><span>GROWING CONNECTIONS, NATURALLY</span></div></div>
    <div className="market-toolbar"><div><h2>Explore crops</h2><p>{loading ? "Finding fresh listings…" : `${filtered.length} ${filtered.length === 1 ? "listing" : "listings"} to explore`}</p></div><div className="market-search"><Search size={17} /><input aria-label="Search crops or locations" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search crop or location" /></div></div>
    {error ? <div className="ws-empty" role="alert"><span className="ws-empty-icon"><Leaf size={29} /></span><h3>Something went wrong</h3><p>{error}</p><button type="button" className="ws-button ws-button--light" onClick={() => window.location.reload()}>Try again</button></div> : loading ? <div className="ws-loading" role="status"><span className="ws-spinner" /> Loading listings…</div> : filtered.length === 0 ? <div className="ws-empty"><span className="ws-empty-icon"><ShoppingBasket size={30} strokeWidth={1.5} /></span><h3>{query ? "Nothing found just yet" : "A fresh start awaits"}</h3><p>{query ? "Try a different crop name or location." : "There aren’t any crop listings to explore right now."}</p>{query && <button type="button" className="ws-button ws-button--light" onClick={() => setSearch("")}>Clear search</button>}</div> : <div className="market-grid">{filtered.map((crop, index) => {
      const available = Number(crop.quantity) > 0;
      return <article className="market-card" key={crop._id} style={{ animationDelay: `${Math.min(index, 6) * 0.05}s` }}><div className={`market-card-visual tone-${index % 3}`}><div className="market-card-pattern" /><span className="market-crop-mark"><Sprout size={55} strokeWidth={1.05} /></span><span className={`market-availability${available ? "" : " unavailable"}`}><span />{available ? "Available" : "Unavailable"}</span><span className="market-visual-index">AGRIHUB / PRODUCE</span></div><div className="market-card-content"><div className="market-card-top"><div><span className="market-label">FARMER LISTING</span><h3>{crop.name || "Crop listing"}</h3></div><span className="market-card-leaf"><Leaf size={16} /></span></div><p className="market-location"><MapPin size={14} /> {crop.location || "Location not specified"}</p><div className="market-card-meta"><div><span>PRICE / UNIT</span><strong>₹{crop.price ?? "—"}</strong></div><div><span>AVAILABLE</span><strong>{crop.quantity ?? "—"} <small>units</small></strong></div></div><button type="button" className={`market-add${added === crop._id ? " added" : ""}`} disabled={!available} onClick={() => handleAdd(crop)}>{added === crop._id ? <><Check size={16} /> Added to cart</> : <>Add to cart <ArrowRight size={16} /></>}</button></div></article>;
    })}</div>}
    <div className="ws-footnote"><Leaf size={15} /><span>Saving a request holds stock for 15 minutes. Requests appear in the farmer’s inbox; checkout is for demo payments only.</span></div>
  </div>;
}
