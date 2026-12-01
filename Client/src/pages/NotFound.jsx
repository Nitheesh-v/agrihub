import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { Sprout } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { ROLE_HOME } from "@/routes/ProtectedRoute";

export default function NotFound() {
  const { token, user } = useSelector((state) => state.auth);
  const destination = token && user ? ROLE_HOME[user.role] || "/" : "/";

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-stone-50 px-6 text-center">
      <span className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-700">
        <Sprout className="h-7 w-7 text-white" />
      </span>
      <p className="text-5xl font-semibold tracking-tight text-stone-900">404</p>
      <p className="mt-2 text-sm text-stone-500">We couldn't find the page you were looking for.</p>
      <Link to={destination} className="mt-6">
        <Button>Back to {token ? "dashboard" : "home"}</Button>
      </Link>
    </div>
  );
}
