/**
 * Minimal structured logger.
 *
 * Deliberately tiny: this app does not need a logging framework, but it does
 * need to stop scattering bare `console.log` through controllers (which leak
 * request bodies and payment details into production logs).
 */
const { env } = require("../config/env");

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };

const configured = () => {
  if (env.isTest) return "error";
  if (env.isProduction) return "info";
  return process.env.LOG_LEVEL || "debug";
};

const shouldLog = (level) => LEVELS[level] <= LEVELS[configured()];

const format = (level, message, meta) => {
  const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} ${message}`;
  if (meta === undefined) return line;
  const detail = meta instanceof Error ? (meta.stack || meta.message) : meta;
  return `${line} ${typeof detail === "string" ? detail : JSON.stringify(detail)}`;
};

const write = (level, message, meta) => {
  if (!shouldLog(level)) return;
  const line = format(level, message, meta);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
};

module.exports = {
  error: (message, meta) => write("error", message, meta),
  warn: (message, meta) => write("warn", message, meta),
  info: (message, meta) => write("info", message, meta),
  debug: (message, meta) => write("debug", message, meta),
};
