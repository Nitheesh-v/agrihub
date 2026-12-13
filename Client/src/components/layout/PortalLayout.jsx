import { createElement, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { ArrowRight, Building2, ClipboardList, FilePlus2, LayoutDashboard, LogOut, Menu, Inbox, PackagePlus, ShoppingBasket, ShoppingCart, Sprout, UsersRound, Wheat, X } from "lucide-react";
import { logout } from "@/redux/slices/authSlice";
import { clearCart } from "@/redux/slices/cartSlice";
import Brand from "./Brand";
import "./portal.css";

const portals = {
  farmer: { title: "Farmer workspace", label: "Farmer", icon: Sprout, welcome: "Cultivate what’s next.", links: [
    { to: "/farmer/dashboard", label: "Overview", icon: LayoutDashboard },
    { to: "/farmer/requests", label: "Buyer requests", icon: Inbox },
    { to: "/farmer/crops", label: "My crops", icon: Sprout },
    { to: "/farmer/contracts", label: "Explore contracts", icon: ClipboardList },
    { to: "/farmer/my-contracts", label: "My contracts", icon: Wheat },
    { to: "/farmer/add-crop", label: "List a crop", icon: PackagePlus },
  ], primary: { to: "/farmer/add-crop", label: "List a crop" } },
  company: { title: "Company workspace", label: "Company", icon: Building2, welcome: "Partnerships start here.", links: [
    { to: "/company/dashboard", label: "Overview", icon: LayoutDashboard },
    { to: "/company/contracts", label: "My contracts", icon: ClipboardList },
    { to: "/company/create-contract", label: "Create contract", icon: FilePlus2 },
  ], primary: { to: "/company/create-contract", label: "Create contract" } },
  buyer: { title: "Buyer workspace", label: "Buyer", icon: ShoppingBasket, welcome: "Discover something good.", links: [
    { to: "/buyer/marketplace", label: "Marketplace", icon: ShoppingBasket },
    { to: "/buyer/cart", label: "My cart", icon: ShoppingCart, cart: true },
    { to: "/buyer/orders", label: "My orders", icon: ClipboardList },
  ], primary: { to: "/buyer/marketplace", label: "Explore crops" } },
  admin: { title: "Admin workspace", label: "Administrator", icon: UsersRound, welcome: "A clearer view of your community.", links: [
    { to: "/admin", label: "Users & verification", icon: UsersRound, end: true },
  ] },
};

export default function PortalLayout({ role }) {
  const [open, setOpen] = useState(false);
  const { user } = useSelector((state) => state.auth);
  const cartCount = useSelector((state) => state.cart.items.reduce((total, item) => total + item.quantity, 0));
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const portal = portals[role];
  const current = portal.links.find((link) => link.to === location.pathname) || portal.links[0];
  const initials = (user?.name || portal.label).trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const signOut = () => { dispatch(clearCart()); dispatch(logout()); navigate("/login", { replace: true }); };

  return <div className={`portal-shell portal-shell--${role}`}>
    {open && <button type="button" className="portal-scrim" aria-label="Close navigation" onClick={() => setOpen(false)} />}
    <aside className={`portal-sidebar${open ? " is-open" : ""}`} aria-label={`${portal.label} navigation`}>
      <div className="portal-brand"><Brand light /><button type="button" className="portal-close" aria-label="Close navigation" onClick={() => setOpen(false)}><X size={20} /></button></div>
      <div className="portal-workspace"><span className="portal-workspace-icon"><portal.icon size={17} /></span><span><small>YOUR WORKSPACE</small><strong>{portal.label}</strong></span></div>
      <div className="portal-section-label">MENU</div>
      <nav className="portal-nav">{portal.links.map(({ to, label, icon: Icon, cart, end }) => <NavLink key={to} to={to} end={end} onClick={() => setOpen(false)} className={({ isActive }) => `portal-nav-link${isActive || (location.pathname === `/${role}` && to.endsWith(role === "buyer" ? "/marketplace" : "/dashboard")) ? " is-active" : ""}`}>{createElement(Icon, { size: 18, strokeWidth: 1.65 })}<span>{label}</span>{cart && cartCount > 0 && <span className="portal-count">{cartCount}</span>}</NavLink>)}</nav>
      <div className="portal-sidebar-bottom"><div className="portal-sidebar-note"><Sprout size={21} strokeWidth={1.4} /><strong>Growing together.</strong><span>Better connections begin here.</span></div><div className="portal-profile"><div className="portal-avatar">{initials}</div><div className="portal-profile-info"><strong>{user?.name || portal.label}</strong><small>{portal.label}</small></div><button type="button" onClick={signOut} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button></div></div>
    </aside>
    <div className="portal-main"><header className="portal-topbar"><div className="portal-top-left"><button type="button" className="portal-menu" aria-label="Open navigation" aria-expanded={open} onClick={() => setOpen(true)}><Menu size={21} /></button><div className="portal-breadcrumb"><span>{portal.title}</span><span className="portal-breadcrumb-slash">/</span><strong>{current.label}</strong></div></div><div className="portal-top-right"><Link to="/" className="portal-view-site">View website <ArrowRight size={14} /></Link><div className="portal-top-avatar" title={user?.name || portal.label}>{initials}</div></div></header>
      <div className="portal-content"><Outlet /></div>
      <footer className="portal-footer"><span>© {new Date().getFullYear()} AgriHub</span><span>{portal.welcome}</span></footer>
    </div>
  </div>;
}
