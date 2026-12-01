const jwt = require("jsonwebtoken");
const { env } = require("../config/env");
const AppError = require("./AppError");

/** Short-lived access token — the only token the SPA needs to hold. */
const signAccessToken = (user) =>
  jwt.sign({ id: user._id.toString(), role: user.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  });

/**
 * Verify an access token.
 *
 * Normalises jsonwebtoken's error types into 401s so an expired or tampered
 * token never surfaces as a 500.
 */
const verifyAccessToken = (token) => {
  try {
    return jwt.verify(token, env.JWT_SECRET);
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      throw AppError.unauthorized("Session expired, please log in again");
    }
    throw AppError.unauthorized("Invalid token");
  }
};

module.exports = { signAccessToken, verifyAccessToken };
