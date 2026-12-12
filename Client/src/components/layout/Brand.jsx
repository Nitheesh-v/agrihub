import { Link } from "react-router-dom";
import { Sprout } from "lucide-react";
import "./brand.css";

export default function Brand({ light = false }) {
  return (
    <Link to="/" className={`brand-lockup${light ? " brand-lockup--light" : ""}`} aria-label="AgriHub home">
      <span className="brand-mark"><Sprout size={20} strokeWidth={1.8} /></span>
      <span>agri<span className="brand-hub">hub</span><span className="brand-dot">.</span></span>
    </Link>
  );
}
