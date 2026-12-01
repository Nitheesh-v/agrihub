const AppError = require("../utils/AppError");
const logger = require("../utils/logger");
const { env } = require("../config/env");

/** Wrap an async route handler so rejected promises reach the error handler. */
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

/** 404 for unmatched routes. */
const notFound = (req, res, next) => {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

/**
 * Central error handler.
 *
 * - AppError instances are operational: log at warn, return their message.
 * - Everything else (Mongoose validation, cast errors, Mongo duplicate keys,
 *   programmer mistakes) is an unexpected failure: log in full, return a
 *   generic message so internals never leak to the client.
 */
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let statusCode = 500;
  let message = "Internal server error";
  let details;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    details = err.details;
  } else if (err.name === "ValidationError") {
    statusCode = 400;
    message = "Validation failed";
    details = Object.values(err.errors || {}).map((e) => e.message);
  } else if (err.name === "CastError") {
    statusCode = 400;
    message = `Invalid value for ${err.path}`;
  } else if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyPattern || {})[0] || "field";
    message = `An account with that ${field} already exists`;
  } else if (err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Request body is not valid JSON";
  } else if (err.name === "MongooseError" || err.name === "MongoServerSelectionError") {
    // The database is unreachable or stalled. That is a 503 — the client
    // should retry — not a 500 that suggests a bug in the request.
    statusCode = 503;
    message = "The database is temporarily unavailable. Please try again shortly.";
  } else if (/buffering timed out/i.test(err.message || "")) {
    statusCode = 503;
    message = "The database is temporarily unavailable. Please try again shortly.";
  }

  if (statusCode >= 500) {
    logger.error(`Unhandled error on ${req.method} ${req.originalUrl}`, err);
  } else {
    logger.warn(`${statusCode} ${message} — ${req.method} ${req.originalUrl}`);
  }

  const payload = { success: false, message };
  if (details) payload.details = details;
  if (!env.isProduction && err.stack) payload.stack = err.stack;

  res.status(statusCode).json(payload);
};

module.exports = { asyncHandler, notFound, errorHandler };
