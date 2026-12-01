const mongoose = require("mongoose");
const { env } = require("./env");
const logger = require("../utils/logger");

/**
 * Connect to MongoDB.
 *
 * Exported so the HTTP server can await a live database before it starts
 * accepting traffic, and so tests can reuse the same code path.
 */
async function connectDB() {
  mongoose.set("strictQuery", true);

  await mongoose.connect(env.MONGO_URI, {
    serverSelectionTimeoutMS: 10000,
  });

  logger.info("MongoDB connected");

  mongoose.connection.on("error", (err) => {
    logger.error("MongoDB connection error", err.message);
  });

  mongoose.connection.on("disconnected", () => {
    logger.warn("MongoDB disconnected");
  });

  return mongoose.connection;
}

async function disconnectDB() {
  await mongoose.connection.close();
}

module.exports = { connectDB, disconnectDB };
