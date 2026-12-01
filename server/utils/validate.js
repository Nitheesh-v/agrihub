const AppError = require("./AppError");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const trim = (value) => (typeof value === "string" ? value.trim() : "");

/** Require a non-empty trimmed string within a length bound. */
const requireString = (value, field, { min = 1, max = 200 } = {}) => {
  const str = trim(value);
  if (str.length < min) throw AppError.badRequest(`${field} is required`);
  if (str.length > max) throw AppError.badRequest(`${field} must be at most ${max} characters`);
  return str;
};

const optionalString = (value, field, { max = 200 } = {}) => {
  const str = trim(value);
  if (!str) return undefined;
  if (str.length > max) throw AppError.badRequest(`${field} must be at most ${max} characters`);
  return str;
};

/** Coerce to a finite number, optionally bounded. */
const requireNumber = (value, field, { min = -Infinity, max = Infinity, integer = false } = {}) => {
  const num = typeof value === "number" ? value : Number(String(value ?? "").trim());
  if (!Number.isFinite(num)) throw AppError.badRequest(`${field} must be a number`);
  if (integer && !Number.isInteger(num)) throw AppError.badRequest(`${field} must be a whole number`);
  if (num < min) throw AppError.badRequest(`${field} must be at least ${min}`);
  if (num > max) throw AppError.badRequest(`${field} must be at most ${max}`);
  return num;
};

const requireEmail = (value) => {
  const email = trim(value).toLowerCase();
  if (!EMAIL_RE.test(email)) throw AppError.badRequest("A valid email address is required");
  return email;
};

const requireEnum = (value, allowed, field) => {
  if (!allowed.includes(value)) {
    throw AppError.badRequest(`${field} must be one of: ${allowed.join(", ")}`);
  }
  return value;
};

const optionalDate = (value, field) => {
  if (value === undefined || value === null || value === "") return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw AppError.badRequest(`${field} is not a valid date`);
  return date;
};

/** Copy only the keys an endpoint is allowed to accept. */
const pick = (source, keys) => {
  const out = {};
  for (const key of keys) {
    if (source && source[key] !== undefined) out[key] = source[key];
  }
  return out;
};

/** Assert a value is present (e.g. a path parameter). */
const requireId = (value, field = "id") => {
  const id = trim(value);
  if (!id) throw AppError.badRequest(`${field} is required`);
  return id;
};

module.exports = {
  trim,
  requireString,
  optionalString,
  requireNumber,
  requireEmail,
  requireEnum,
  optionalDate,
  pick,
  requireId,
};
