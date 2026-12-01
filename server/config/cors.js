const { env } = require("../config/env");
const AppError = require("../utils/AppError");

/**
 * CORS configuration.
 *
 * Previously `app.use(cors())` — a wildcard, meaning any website could call the
 * API with a logged-in user's browser. Now restricted to an explicit allowlist.
 *
 * Requests with no Origin header (server-to-server, curl, same-origin) are
 * allowed through; Origin is a browser-enforced concept and absent elsewhere.
 */
const corsOptions = {
  origin(origin, callback) {
    if (!origin) return callback(null, true);

    if (env.CLIENT_ORIGINS.includes(origin)) return callback(null, true);

    // Reject as a 403 rather than a bare Error, which the error handler would
    // otherwise report as an unexpected 500.
    return callback(AppError.forbidden(`Origin ${origin} is not allowed by CORS`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  maxAge: 86400,
};

module.exports = { corsOptions };
