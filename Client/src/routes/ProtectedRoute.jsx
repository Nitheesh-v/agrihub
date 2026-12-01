import { useSelector } from "react-redux";
import { Navigate, Outlet, useLocation } from "react-router-dom";

const ROLE_HOME = {
  farmer: "/farmer",
  buyer: "/buyer",
  company: "/company",
  admin: "/admin",
};

/**
 * Route guard.
 *
 * Rules, in order:
 *  1. no token            -> /login (remembering where they were going)
 *  2. unverified, non-admin, not already on /verify -> /verify
 *  3. wrong role          -> their own dashboard, not /login
 *
 * Rule 3 previously sent a logged-in farmer who opened a company URL to the
 * login page, which reads as "your session broke".
 */
export default function ProtectedRoute({ role, allowUnverified = false }) {
  const { user, token } = useSelector((state) => state.auth);
  const location = useLocation();

  if (!token) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  const needsVerification =
    !allowUnverified && user?.role !== "admin" && !user?.isVerified && location.pathname !== "/verify";

  if (needsVerification) {
    return <Navigate to="/verify" replace />;
  }

  if (role && user?.role !== role) {
    return <Navigate to={ROLE_HOME[user?.role] || "/login"} replace />;
  }

  return <Outlet />;
}

export { ROLE_HOME };
