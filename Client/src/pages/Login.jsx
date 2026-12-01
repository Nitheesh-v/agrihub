import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { Sprout, ArrowRight, ShieldCheck, Leaf } from "lucide-react";
import { login, clearAuthError } from "@/redux/slices/authSlice";
import { Button, Input, Alert } from "@/components/ui/primitives";
import { ROLE_HOME } from "@/routes/ProtectedRoute";

const HIGHLIGHTS = [
  "Contract farming with staged, milestone-based funding",
  "Direct marketplace — no middlemen taking a cut",
  "Both parties sign the agreement in-app",
  "Crop insurance and risk sharing on every contract",
];

export default function Login() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { status, error, user } = useSelector((state) => state.auth);

  const [form, setForm] = useState({ email: "", password: "" });

  useEffect(() => {
    dispatch(clearAuthError());
  }, [dispatch]);

  useEffect(() => {
    if (status === "authenticated" && user) {
      navigate(location.state?.from || ROLE_HOME[user.role] || "/", { replace: true });
    }
  }, [status, user, navigate, location.state]);

  const handleSubmit = (event) => {
    event.preventDefault();
    dispatch(login(form));
  };

  const sessionExpired = new URLSearchParams(location.search).get("session") === "expired";

  return (
    <div className="flex min-h-screen bg-white">
      {/* Brand panel */}
      <div className="relative hidden w-[45%] overflow-hidden bg-emerald-950 lg:flex lg:flex-col lg:justify-end">
        <div className="absolute inset-0 opacity-20">
          <img
            src="https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80"
            alt=""
            className="h-full w-full object-cover"
          />
        </div>
        <div className="relative z-10 p-12">
          <div className="mb-8 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600">
              <Sprout className="h-5 w-5 text-white" />
            </span>
            <span className="text-lg font-semibold text-white">AgriHub</span>
          </div>

          <h1 className="max-w-sm text-3xl font-semibold leading-tight text-emerald-50">
            Farming smarter, together.
          </h1>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-emerald-200/80">
            One platform for farmers, buyers, and agri companies to trade, fund, and grow.
          </p>

          <ul className="mt-8 space-y-2.5">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-emerald-100/80">
                <Leaf className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700">
              <Sprout className="h-4 w-4 text-white" />
            </span>
            <span className="font-semibold text-stone-900">AgriHub</span>
          </div>

          <h2 className="text-2xl font-semibold text-stone-900">Welcome back</h2>
          <p className="mt-1 text-sm text-stone-500">Sign in to continue to your dashboard.</p>

          {sessionExpired && (
            <Alert tone="warning" className="mt-5">
              Your session expired. Please sign in again.
            </Alert>
          )}

          {error && (
            <Alert tone="error" className="mt-5">
              {error}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <Input
              label="Email address"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />

            <div>
              <Input
                label="Password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
              <div className="mt-1.5 text-right">
                <Link to="/forgot-password" className="text-xs font-medium text-emerald-700 hover:underline">
                  Forgot password?
                </Link>
              </div>
            </div>

            <Button type="submit" size="lg" className="w-full" loading={status === "loading"}>
              Sign in
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="mt-6 flex items-center gap-3">
            <span className="h-px flex-1 bg-stone-200" />
            <span className="text-xs text-stone-400">New to AgriHub?</span>
            <span className="h-px flex-1 bg-stone-200" />
          </div>

          <Link to="/register">
            <Button variant="secondary" size="lg" className="mt-4 w-full">
              Create an account
            </Button>
          </Link>

          <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-stone-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            Accounts are verified before trading begins
          </p>
        </div>
      </div>
    </div>
  );
}
