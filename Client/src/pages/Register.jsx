import { createElement, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Building2, Eye, EyeOff, LockKeyhole, Mail, ShoppingBasket, Sprout, UserRound } from "lucide-react";
import AuthShell from "@/components/layout/AuthShell";
import { registerUser } from "@/services/authService";

const roles = [
  { value: "farmer", label: "Farmer", icon: Sprout },
  { value: "buyer", label: "Buyer", icon: ShoppingBasket },
  { value: "company", label: "Company", icon: Building2 },
];

export default function Register() {
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "farmer" });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await registerUser(form);
      navigate("/login", { state: { registered: true } });
    } catch (err) {
      setError(err.response?.data?.message || "We couldn’t create your account. Please try again.");
    } finally { setLoading(false); }
  };

  return <AuthShell eyebrow="LET’S GET GROWING" title={<>A fresh start <em>begins here.</em></>} subtitle="Create your account and find your place in AgriHub." footer={<>Already have an account? <Link to="/login">Sign in <ArrowRight size={14} /></Link></>}>
    <form className="auth-form auth-form--register" onSubmit={handleSubmit}>
      {error && <div className="auth-error" role="alert">{error}</div>}
      <fieldset className="auth-role-field"><legend>I’m joining as a</legend><div className="auth-roles">{roles.map(({ value, label, icon: Icon }) => <label className={`auth-role${form.role === value ? " selected" : ""}`} key={value}><input type="radio" name="role" value={value} checked={form.role === value} onChange={() => setForm({ ...form, role: value })} />{createElement(Icon, { size: 18, strokeWidth: 1.7 })}<span>{label}</span></label>)}</div></fieldset>
      <div className="auth-field"><label htmlFor="register-name">Full name</label><div className="auth-input-wrap"><UserRound size={17} /><input id="register-name" type="text" autoComplete="name" maxLength={100} placeholder="Your full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div></div>
      <div className="auth-field"><label htmlFor="register-email">Email address</label><div className="auth-input-wrap"><Mail size={17} /><input id="register-email" type="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></div></div>
      <div className="auth-field"><label htmlFor="register-password">Password</label><div className="auth-input-wrap"><LockKeyhole size={17} /><input id="register-password" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} placeholder="Create a password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /><button className="auth-reveal" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div><span className="auth-hint">At least 8 characters, maximum 72 UTF-8 bytes.</span></div>
      <button className="auth-submit" type="submit" disabled={loading}>{loading ? "Creating your account…" : "Create your account"}<ArrowRight size={17} /></button>
    </form>
  </AuthShell>;
}
