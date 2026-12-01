import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { Sprout, Tractor, ShoppingBasket, Building2 } from "lucide-react";
import { register, clearAuthError } from "@/redux/slices/authSlice";
import { Button, Input, Alert } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const ROLES = [
  { value: "farmer", label: "Farmer", description: "List produce and take contracts", icon: Tractor },
  { value: "buyer", label: "Buyer", description: "Buy produce from the marketplace", icon: ShoppingBasket },
  { value: "company", label: "Company", description: "Fund crops, offer contracts", icon: Building2 },
];

export default function Register() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { status, error, user } = useSelector((state) => state.auth);

  const [form, setForm] = useState({ name: "", email: "", password: "", role: "farmer" });
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    dispatch(clearAuthError());
  }, [dispatch]);

  useEffect(() => {
    if (status === "authenticated" && user) navigate("/verify", { replace: true });
  }, [status, user, navigate]);

  const validate = () => {
    const errors = {};
    if (form.name.trim().length < 2) errors.name = "Please enter your full name";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email)) errors.email = "Enter a valid email address";
    if (form.password.length < 8) errors.password = "Use at least 8 characters";
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!validate()) return;
    dispatch(register({ ...form, name: form.name.trim(), email: form.email.trim() }));
  };

  return (
    <div className="flex min-h-screen bg-stone-50">
      <div className="relative hidden w-[42%] overflow-hidden bg-emerald-950 lg:flex lg:flex-col lg:justify-center">
        <div className="absolute inset-0 opacity-20">
          <img
            src="https://images.unsplash.com/photo-1625246333195-78d9c38ad449?auto=format&fit=crop&w=1000&q=80"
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
            Grow your agriculture business.
          </h1>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-emerald-200/80">
            Join farmers, buyers, and companies trading directly — with contracts, staged funding,
            and insurance built in.
          </p>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <h2 className="text-2xl font-semibold text-stone-900">Create your account</h2>
          <p className="mt-1 text-sm text-stone-500">
            You'll be asked to submit ID documents for verification next.
          </p>

          {error && (
            <Alert tone="error" className="mt-5">
              {error}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <Input
              label="Full name"
              name="name"
              autoComplete="name"
              placeholder="Ravi Kumar"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              error={fieldErrors.name}
            />

            <Input
              label="Email address"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              error={fieldErrors.email}
            />

            <Input
              label="Password"
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              error={fieldErrors.password}
              hint={!fieldErrors.password ? "Minimum 8 characters" : undefined}
            />

            <fieldset>
              <legend className="mb-1.5 text-xs font-medium uppercase tracking-wide text-stone-500">
                I am a
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {ROLES.map(({ value, label, description, icon: Icon }) => {
                  const selected = form.role === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setForm({ ...form, role: value })}
                      aria-pressed={selected}
                      className={cn(
                        "flex flex-col items-center gap-1 rounded-xl border px-2 py-3 text-center transition-all",
                        selected
                          ? "border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200"
                          : "border-stone-200 bg-white text-stone-500 hover:border-stone-300"
                      )}
                    >
                      <Icon className={cn("h-5 w-5", selected ? "text-emerald-700" : "text-stone-400")} />
                      <span className="text-xs font-medium">{label}</span>
                      <span className="text-[0.62rem] leading-tight text-stone-400">{description}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <Button type="submit" size="lg" className="w-full" loading={status === "loading"}>
              Create account
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-stone-500">
            Already have an account?{" "}
            <Link to="/login" className="font-medium text-emerald-700 hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
