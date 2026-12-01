const User = require("../models/User");
const AppError = require("../utils/AppError");
const { asyncHandler } = require("./errorMiddleware");
const { verifyAccessToken } = require("../utils/tokens");

/**
 * Authenticate the request from the `Authorization: Bearer <token>` header and
 * load the caller onto `req.user`.
 *
 * Deliberately does *not* enforce verification: endpoints that unverified users
 * must reach (submitting a verification request, reading their own profile) are
 * opted out per-route via `requireVerified`, rather than by string-matching the
 * URL. The previous implementation skipped the verification gate whenever
 * `req.originalUrl` contained "/api/auth/verify", which any caller could trigger
 * by adding `?next=/api/auth/verify` to an unrelated request.
 */
const protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : null;

  if (!token) throw AppError.unauthorized("No token provided");

  const decoded = verifyAccessToken(token);
  const user = await User.findById(decoded.id);

  if (!user) throw AppError.unauthorized("User no longer exists");

  req.user = user;
  next();
});

/** Block callers whose account has not been approved by an admin. */
const requireVerified = (req, res, next) => {
  if (req.user.role === "admin") return next();

  if (!req.user.isVerified) {
    return next(
      AppError.forbidden(
        "Account not verified. Submit your documents and wait for admin approval."
      )
    );
  }

  next();
};

/**
 * Restrict a route to one or more roles.
 *
 * Includes the `!req.user` guard that the old `roleMiddleware` copy lacked, so
 * this can never throw a TypeError if it is ever mounted without `protect`.
 */
const authorizeRoles =
  (...roles) =>
  (req, res, next) => {
    if (!req.user) return next(AppError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(
        AppError.forbidden(`This action requires role: ${roles.join(" or ")}`)
      );
    }
    next();
  };

/** Shorthand for routes that need a verified, role-restricted caller. */
const protectRole = (...roles) => [protect, requireVerified, authorizeRoles(...roles)];

module.exports = { protect, requireVerified, authorizeRoles, protectRole };
