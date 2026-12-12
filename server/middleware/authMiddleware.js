const jwt = require("jsonwebtoken");
const User = require("../models/User");

// Authenticate first; verification submission must also work for unverified users.
exports.authenticate = async (req, res, next) => {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || "");
  if (!match) return res.status(401).json({ message: "Authentication required." });

  try {
    const decoded = jwt.verify(match[1], process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("-password");
    if (!user) return res.status(401).json({ message: "Invalid or expired token." });
    req.user = user;
    return next();
  } catch (error) {
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError" || error.name === "CastError") {
      return res.status(401).json({ message: "Invalid or expired token." });
    }
    return res.status(500).json({ message: "Unable to authenticate. Please try again." });
  }
};

exports.requireVerification = (req, res, next) => {
  if (req.user.role !== "admin" && !req.user.isVerified) {
    return res.status(403).json({ message: "Account not verified. Please verify first." });
  }
  return next();
};

exports.protect = [exports.authenticate, exports.requireVerification];

exports.authorizeRoles = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: "Authentication required." });
  if (!roles.includes(req.user.role)) return res.status(403).json({ message: "Access denied." });
  return next();
};
