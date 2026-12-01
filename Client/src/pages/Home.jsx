import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  Sprout,
  ArrowRight,
  Handshake,
  Wallet,
  ShieldCheck,
  ShoppingBasket,
  Tractor,
  Building2,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { ROLE_HOME } from "@/routes/ProtectedRoute";

const FEATURES = [
  {
    icon: Handshake,
    title: "Contract farming",
    description:
      "Companies publish crop contracts; farmers apply and get awarded one with an auto-generated, signed agreement.",
  },
  {
    icon: Wallet,
    title: "Staged funding",
    description:
      "Money is released per growth stage — sowing, growth, harvest — so cash reaches the farmer when it is actually needed.",
  },
  {
    icon: ShieldCheck,
    title: "Insurance & risk sharing",
    description:
      "Every contract can carry crop insurance and a negotiated risk split between the farmer and the buyer.",
  },
  {
    icon: ShoppingBasket,
    title: "Direct marketplace",
    description:
      "Sell surplus produce straight to buyers at your own price, with no intermediary taking a cut.",
  },
  {
    icon: Tractor,
    title: "Verified participants",
    description:
      "ID verification for farmers, buyers, and companies before any money changes hands.",
  },
  {
    icon: Building2,
    title: "Built for agri-business",
    description:
      "Dashboards for farmers, companies, buyers, and admins — each sees exactly what they need.",
  },
];

const STEPS = [
  { title: "Create an account", detail: "Pick farmer, buyer, or company and submit an ID document." },
  { title: "Get verified", detail: "An admin reviews your document — usually within a day." },
  { title: "Trade or contract", detail: "List produce, buy from the marketplace, or fund a crop contract." },
  { title: "Get paid in stages", detail: "Staged payouts and a signed agreement protect both sides." },
];

export default function Home() {
  const { token, user } = useSelector((state) => state.auth);
  const dashboard = token && user ? ROLE_HOME[user.role] : null;

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700">
              <Sprout className="h-4.5 w-4.5 text-white" />
            </span>
            <span className="font-semibold text-stone-900">AgriHub</span>
          </Link>

          <nav className="flex items-center gap-2">
            {dashboard ? (
              <Link to={dashboard}>
                <Button size="sm">
                  Go to dashboard
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="sm">
                    Sign in
                  </Button>
                </Link>
                <Link to="/register">
                  <Button size="sm">Get started</Button>
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-emerald-950">
        <div className="absolute inset-0 opacity-25">
          <img
            src="https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1600&q=80"
            alt=""
            className="h-full w-full object-cover"
          />
        </div>

        <div className="relative mx-auto max-w-6xl px-5 py-24 lg:py-32">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-700/50 bg-emerald-900/50 px-3 py-1 text-xs font-medium text-emerald-200">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Verified farmers · Signed contracts · Staged payments
          </span>

          <h1 className="mt-6 max-w-2xl text-4xl font-semibold leading-[1.15] text-white sm:text-5xl">
            The marketplace and contract platform for Indian agriculture.
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-emerald-100/80">
            AgriHub connects farmers directly with buyers and agri-companies — with crop contracts,
            milestone-based funding, and insurance handled in one place.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/register">
              <Button size="lg">
                Create a free account
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/login">
              <Button size="lg" variant="secondary">
                Sign in
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="text-2xl font-semibold text-stone-900">Everything a farming deal needs</h2>
        <p className="mt-2 max-w-2xl text-sm text-stone-500">
          Built around how agricultural trade actually works — not a generic e-commerce clone.
        </p>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="rounded-2xl border border-stone-200 bg-white p-5 transition-shadow hover:shadow-md"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50">
                <Icon className="h-5 w-5 text-emerald-700" />
              </span>
              <h3 className="mt-4 text-sm font-semibold text-stone-900">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-500">{description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="border-y border-stone-200 bg-stone-50">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="text-2xl font-semibold text-stone-900">How it works</h2>

          <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <li key={step.title}>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-700 text-sm font-semibold text-white">
                  {index + 1}
                </span>
                <h3 className="mt-3 text-sm font-semibold text-stone-900">{step.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-stone-500">{step.detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-5 py-20">
        <div className="rounded-3xl bg-emerald-900 px-8 py-14 text-center">
          <h2 className="text-2xl font-semibold text-white">Ready to trade directly?</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-emerald-100/80">
            Join as a farmer, buyer, or company. Verification takes a day; the first contract can
            start the same week.
          </p>
          <Link to="/register" className="mt-6 inline-block">
            <Button size="lg" variant="accent">
              Get started
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </section>

      <footer className="border-t border-stone-200 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 text-sm text-stone-400 sm:flex-row">
          <p>© {new Date().getFullYear()} AgriHub. Built for farmers.</p>
          <div className="flex gap-5">
            <Link to="/login" className="hover:text-stone-600">
              Sign in
            </Link>
            <Link to="/register" className="hover:text-stone-600">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
