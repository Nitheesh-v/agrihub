import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import AuthShell from "@/components/layout/AuthShell";
import { loginUser } from "@/services/authService";
import { loginSuccess } from "@/redux/slices/authSlice";

export default function Login() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const { state } = useLocation();
  const dispatch = useDispatch();

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { data } = await loginUser(form);
      dispatch(loginSuccess(data));
      const dashboard = { admin: "/admin", farmer: "/farmer", company: "/company", buyer: "/buyer" };
      navigate(dashboard[data.user.role] || "/login", { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || "We couldn’t sign you in. Please try again.");
    } finally { setLoading(false); }
  };

  return <AuthShell eyebrow="WELCOME BACK" title={<>Good to see you <em>again.</em></>} subtitle="Sign in to pick up where you left off." footer={<>New to AgriHub? <Link to="/register">Create an account <ArrowRight size={14} /></Link></>}>
    <form className="auth-form" onSubmit={handleSubmit}>
      {state?.registered && !error && <div className="auth-success" role="status">Your account is ready. Sign in to continue.</div>}
      {error && <div className="auth-error" role="alert">{error}</div>}
      <div className="auth-field"><label htmlFor="login-email">Email address</label><div className="auth-input-wrap"><Mail size={17} /><input id="login-email" type="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></div></div>
      <div className="auth-field"><label htmlFor="login-password">Password</label><div className="auth-input-wrap"><LockKeyhole size={17} /><input id="login-password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /><button className="auth-reveal" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></div>
      <button className="auth-submit" type="submit" disabled={loading}>{loading ? "Signing in…" : "Sign in to AgriHub"}<ArrowRight size={17} /></button>
      <p className="auth-note">A little connection goes a long way. <span>✳</span></p>
    </form>
  </AuthShell>;
}
