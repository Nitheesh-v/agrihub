/**
 * An error that carries an HTTP status code and is safe to show to the client.
 *
 * Anything thrown that is *not* an AppError is treated as an unexpected
 * failure: it is logged in full and reported to the client as a generic 500,
 * so internal details (stack traces, driver messages) never leak.
 */
class AppError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message, details) {
    return new AppError(400, message, details);
  }

  static unauthorized(message = "Not authenticated") {
    return new AppError(401, message);
  }

  static forbidden(message = "Access denied") {
    return new AppError(403, message);
  }

  static notFound(message = "Resource not found") {
    return new AppError(404, message);
  }

  static conflict(message, details) {
    return new AppError(409, message, details);
  }

  static internal(message = "Something went wrong") {
    return new AppError(500, message);
  }
}

module.exports = AppError;
