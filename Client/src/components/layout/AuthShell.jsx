import { ArrowLeft, ArrowUpRight, Leaf } from "lucide-react";
import { Link } from "react-router-dom";
import Brand from "./Brand";
import farmImage from "@/assets/farm-editorial.jpg";
import "./auth.css";

export default function AuthShell({ eyebrow, title, subtitle, children, footer }) {
  return (
    <div className="auth-page">
      <div className="auth-form-side">
        <div className="auth-topbar"><Brand /><Link to="/" className="auth-back"><ArrowLeft size={15} /> Back to home</Link></div>
        <main className="auth-content"><div className="auth-eyebrow"><span /> {eyebrow}</div><h1>{title}</h1><p className="auth-subtitle">{subtitle}</p>{children}<div className="auth-footer">{footer}</div></main>
        <p className="auth-copyright">© {new Date().getFullYear()} AgriHub <span>·</span> Growing connections, naturally.</p>
      </div>
      <aside className="auth-visual" aria-label="AgriHub community">
        <img src={farmImage} alt="Green agricultural fields at sunrise" />
        <div className="auth-visual-overlay" />
        <div className="auth-visual-top"><span><Leaf size={15} /> ROOTED IN CONNECTION</span><ArrowUpRight size={19} /></div>
        <div className="auth-visual-copy"><span className="auth-visual-kicker">GROWING SOMETHING BETTER</span><h2>Good things grow<br /><em>together.</em></h2><p>A place for the people who grow, buy, and build the future of agriculture.</p><div className="auth-visual-line" /><span className="auth-visual-bottom">FROM THE GROUND UP <span>✳</span> AGRIHUB</span></div>
      </aside>
    </div>
  );
}
