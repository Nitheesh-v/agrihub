const { assertEnv, env } = require("./config/env");
const logger = require("./utils/logger");

/**
 * Entry point.
 *
 * Order matters: validate configuration, connect the database, and only then
 * start listening. The previous version called `connectDB()` without awaiting
 * it, so the API accepted traffic while Mongo was still connecting — which
 * turned configuration errors into confusing runtime 500s.
 */
const start = async () => {
  try {
    assertEnv();
  } catch (err) {
    logger.error("Configuration error", err.message);
    process.exit(1);
  }

  const { connectDB, disconnectDB } = require("./config/db");
  const createApp = require("./app");

  try {
    await connectDB();
  } catch (err) {
    logger.error("Could not connect to MongoDB", err.message);
    process.exit(1);
  }

  const app = createApp();

  // Bind to 0.0.0.0 so the app is reachable from containers and preview proxies,
  // not just loopback.
  const server = app.listen(env.PORT, "0.0.0.0", () => {
    logger.info(`AgriHub API listening on port ${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = async (signal) => {
    logger.info(`${signal} received, shutting down`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    // Force-exit if connections refuse to drain.
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  process.on("unhandledRejection", (reason) => {
    logger.error("Unhandled promise rejection", reason);
  });

  return server;
};

if (require.main === module) {
  start();
}

module.exports = start;
