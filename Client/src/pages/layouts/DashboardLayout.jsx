import { useState } from "react";
import { Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { Menu, X, LogOut, Sprout, ShieldAlert } from "lucide-react";
import { logout } from "@/redux/slices/authSlice";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/primitives";

/**
 * One dashboard shell for all four roles.
 *
 * Replaces four ~130-line layout files that each re-implemented the same
 * sidebar, overlay, hamburger, and hardcoded lorem-style user card
 * ("Admin / Verified Farmer", "FASSAI", "Buyer User"). Those numbers and names
 * were static strings; this shell shows the real signed-in user.
 */
const PALETTES = {
  farmer: { from: "from-emerald-950", to: "to-emerald-800", accent: "text-emerald-300" },
  company: { from: "from-blue-950", to: "to-blue-800", accent: "text-blue-300" },
  buyer: { from: "from-amber-950", to: "to-amber-800", accent: "text-amber-300" },
  admin: { from: "from-stone-950", to: "to-stone-800", accent: "text-stone-300" },
};

const ROLE_LABEL = {
  farmer: "Farmer Portal",
  company: "Company Portal",
  buyer: "Buyer Portal",
  admin: "Admin Console",
};

export default function DashboardLayout({ role, navItems, title }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);

  const palette = PALETTES[role] || PALETTES.farmer;

  const handleLogout = () => {
    dispatch(logout());
    navigate("/login", { replace: true });
  };

  const initials = (user?.name || "?")
    .split(" ")
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex min-h-screen bg-stone-50">
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-gradient-to-b",
          palette.from,
          palette.to,
          "transition-transform duration-300 lg:static lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
          <Link to={`/${role}`} className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <Sprout className="h-5 w-5 text-white" />
            </span>
            <span className="text-base font-semibold text-white">AgriHub</span>
          </Link>
          <button
            className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 lg:hidden"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className={cn("px-5 pb-2 pt-5 text-[0.65rem] font-semibold uppercase tracking-[0.14em]", palette.accent)}>
          {ROLE_LABEL[role]}
        </p>

        <nav className="flex-1 space-y-1 px-3 pb-4">
          {navItems.map(({ to, label, icon: Icon }) => {
            const active = location.pathname === to;
            return (
              <Link
                key={to}
                to={to}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                  active
                    ? "bg-white/15 font-medium text-white"
                    : "text-white/70 hover:bg-white/10 hover:text-white"
                )}
              >
                {Icon && <Icon className="h-4 w-4 shrink-0" />}
                {label}
              </Link>
            );
          })}
        </nav>

        {user && !user.isVerified && role !== "admin" && (
          <Link
            to="/verify"
            className="mx-3 mb-3 flex items-start gap-2 rounded-lg bg-amber-400/15 px-3 py-2.5 text-xs text-amber-100 hover:bg-amber-400/25"
          >
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>Your account is not verified yet. Submit documents →</span>
          </Link>
        )}

        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-3 rounded-lg px-2 py-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20 text-xs font-semibold text-white">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{user?.name || "—"}</p>
              <p className={cn("truncate text-[0.68rem] capitalize", palette.accent)}>
                {user?.isVerified ? `Verified ${role}` : "Unverified"}
              </p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-stone-200 bg-white/90 px-4 py-3 backdrop-blur lg:px-6">
          <button
            className="rounded-lg p-2 text-stone-600 hover:bg-stone-100 lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <h1 className="flex-1 truncate text-sm font-semibold text-stone-800">{title}</h1>

          {user?.isVerified ? (
            <Badge tone="green">Verified</Badge>
          ) : (
            <Badge tone="amber">{user?.verification?.status || "pending"}</Badge>
          )}
        </header>

        <main className="flex-1 px-4 py-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
