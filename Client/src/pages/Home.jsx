import { createElement, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowRight, Check, ChevronRight, Handshake, Leaf, Menu, ShoppingBasket, Sprout, X } from "lucide-react";
import Brand from "@/components/layout/Brand";
import farmImage from "@/assets/farm-editorial.jpg";
import "./home.css";

const ways = [
  { number: "01", icon: Sprout, title: "For farmers", description: "Showcase your harvest, discover contract opportunities, and grow relationships that matter.", action: "Explore as a farmer" },
  { number: "02", icon: ShoppingBasket, title: "For buyers", description: "Explore crop listings and discover produce from the people who grow it.", action: "Explore as a buyer" },
  { number: "03", icon: Handshake, title: "For companies", description: "Create crop contracts, review applications, and build stronger partnerships.", action: "Explore as a company" },
];

const steps = [
  { number: "01", title: "Find your place", description: "Create an account as a farmer, buyer, or company." },
  { number: "02", title: "Discover opportunities", description: "Browse crop listings or explore open contracts." },
  { number: "03", title: "Grow together", description: "Apply for a contract and review the agreement together." },
];

export function Home() {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="home-page">
      <header className="home-nav">
        <div className="home-container home-nav-inner">
          <Brand />
          <nav className="home-desktop-nav" aria-label="Main navigation">
            <a href="#how-it-works">How it works</a>
            <a href="#who-its-for">Who it’s for</a>
            <a href="#our-mission">Our story</a>
          </nav>
          <div className="home-nav-actions">
            <Link to="/login" className="home-signin">Log in</Link>
            <Link to="/register" className="home-button home-button--dark home-nav-cta">Get started <ArrowRight size={15} /></Link>
            <button className="home-menu-button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={21} /> : <Menu size={21} />}</button>
          </div>
        </div>
        {menuOpen && <nav className="home-mobile-nav" aria-label="Mobile navigation">
          <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
          <a href="#who-its-for" onClick={() => setMenuOpen(false)}>Who it’s for</a>
          <a href="#our-mission" onClick={() => setMenuOpen(false)}>Our story</a>
          <Link to="/login" onClick={() => setMenuOpen(false)}>Log in</Link>
          <Link to="/register" className="home-button home-button--dark" onClick={() => setMenuOpen(false)}>Get started <ArrowRight size={16} /></Link>
        </nav>}
      </header>

      <main>
        <section className="home-hero">
          <div className="home-container hero-grid">
            <div className="hero-copy">
              <div className="eyebrow"><span className="eyebrow-dot" /> ROOTED IN CONNECTION</div>
              <h1>Good things grow <em>together.</em></h1>
              <p>A better-connected agricultural community starts here. Discover opportunities, build partnerships, and grow what’s next.</p>
              <div className="hero-actions">
                <Link to="/register" className="home-button home-button--dark home-button--large">Get started <ArrowRight size={17} /></Link>
                <a href="#how-it-works" className="hero-text-link">See how it works <ArrowDown size={16} /></a>
              </div>
              <div className="hero-footnote"><span className="hero-footnote-icon"><Leaf size={16} /></span><span>Thoughtfully built for everyone<br /><strong>from the ground up.</strong></span></div>
            </div>
            <div className="hero-media">
              <div className="hero-image-wrap"><img src={farmImage} alt="A farmer walking through green fields at sunrise" /></div>
              <div className="hero-image-label"><span className="hero-label-icon"><Sprout size={18} /></span><span><strong>Rooted in possibility</strong><small>Growing a better tomorrow, together.</small></span><ArrowRight size={16} /></div>
              <span className="hero-side-label">GROW WITH AGRIHUB · EST. FOR THE FUTURE</span>
            </div>
          </div>
          <div className="home-container hero-bottom"><span>GOOD FOR FARMERS. GOOD FOR EVERYONE.</span><span className="hero-bottom-line" /><span>SCROLL TO EXPLORE <ArrowDown size={13} /></span></div>
        </section>

        <section className="home-intro" id="our-mission">
          <div className="home-container intro-inner"><div className="section-kicker"><span /> THE BIGGER PICTURE</div><p>Better agriculture begins with <em>better connections.</em></p><div className="intro-detail">We’re bringing the people, opportunities, and tools of agriculture a little closer together. <a href="#who-its-for">Discover AgriHub <ArrowRight size={15} /></a></div></div>
        </section>

        <section className="home-ways section-pad" id="who-its-for">
          <div className="home-container"><div className="section-header"><div><div className="section-kicker"><span /> MADE FOR YOUR JOURNEY</div><h2>There’s room for <em>everyone.</em></h2></div><p>Whether you grow it, buy it, or build with it—there’s a place for you here.</p></div>
            <div className="ways-grid">{ways.map(({ number, icon: Icon, title, description, action }) => <article className="way-card" key={number}><div className="way-card-top"><span className="way-icon">{createElement(Icon, { size: 24, strokeWidth: 1.5 })}</span><span className="way-number">{number} / 03</span></div><div><h3>{title}</h3><p>{description}</p></div><Link to="/register" className="way-link">{action} <span><ArrowRight size={16} /></span></Link></article>)}</div>
          </div>
        </section>

        <section className="home-process section-pad" id="how-it-works"><div className="home-container process-grid"><div className="process-lead"><div className="section-kicker section-kicker--light"><span /> SIMPLE BY NATURE</div><h2>From first hello to <em>what’s next.</em></h2><p>A little less complexity. A little more room to grow.</p><Link to="/register" className="home-button home-button--light">Start your journey <ArrowRight size={16} /></Link><div className="process-decoration"><Sprout size={92} strokeWidth={0.7} /></div></div><div className="process-steps">{steps.map(step => <div className="process-step" key={step.number}><span className="step-number">{step.number}</span><div><h3>{step.title}</h3><p>{step.description}</p></div><ChevronRight size={19} /></div>)}<div className="demo-note"><span><Check size={15} /></span><p><strong>A note about payments.</strong> When configured, checkout uses Razorpay Test Mode only. Marketplace requests hold stock for 15 minutes and appear in the farmer’s inbox; no push alerts are sent.</p></div></div></div></section>

        <section className="home-cta section-pad"><div className="home-container"><div className="cta-panel"><div className="cta-leaf"><Leaf size={112} strokeWidth={0.65} /></div><div className="section-kicker"><span /> LET’S GROW SOMETHING GOOD</div><h2>Your next chapter<br /><em>starts here.</em></h2><p>Join a space built around better agricultural connections.</p><Link to="/register" className="home-button home-button--dark home-button--large">Join AgriHub <ArrowRight size={17} /></Link></div></div></section>
      </main>
      <footer className="home-footer"><div className="home-container footer-inner"><div><Brand light /><p>Growing connections, naturally.</p></div><div className="footer-links"><a href="#how-it-works">How it works</a><a href="#who-its-for">Who it’s for</a><Link to="/login">Log in</Link><Link to="/register">Get started</Link></div><p className="footer-copy">© {new Date().getFullYear()} AgriHub. Made for growth.</p></div></footer>
    </div>
  );
}
