/**
 * Shared integration-test harness.
 *
 * These tests need a real MongoDB. They use `mongodb-memory-server`, which
 * downloads a mongod binary on first run — if that is unavailable (offline CI,
 * restricted network), the suite skips cleanly instead of failing.
 *
 * To run against a local mongod instead:
 *   MONGO_URI=mongodb://127.0.0.1:27017/agrihub-test npm test
 */
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-that-is-long-enough-for-tests";
process.env.CLIENT_ORIGINS = "http://localhost:5173";

const path = require("path");

let mongod;
let connected = false;

const setupTestDatabase = async () => {
  const mongoose = require("mongoose");

  if (process.env.MONGO_URI) {
    await mongoose.connect(process.env.MONGO_URI);
    connected = true;
    return mongoose;
  }

  try {
    const { MongoMemoryServer } = require("mongodb-memory-server");
    mongod = await MongoMemoryServer.create({ instance: { dbName: "agrihub-test" } });
    process.env.MONGO_URI = mongod.getUri("agrihub-test");
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
    connected = true;
    return mongoose;
  } catch (err) {
    throw new Error(`SKIP_NO_DATABASE: ${err.message}`);
  }
};

const teardownTestDatabase = async () => {
  if (!connected) return;
  const mongoose = require("mongoose");
  try {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  } finally {
    if (mongod) await mongod.stop();
  }
};

/** Clear every collection between tests without dropping indexes. */
const clearDatabase = async () => {
  if (!connected) return;
  const mongoose = require("mongoose");
  const collections = await mongoose.connection.db.collections();
  for (const collection of collections) {
    await collection.deleteMany({});
  }
};

const getApp = () => {
  const createApp = require(path.resolve(__dirname, "../../app"));
  return createApp();
};

module.exports = { setupTestDatabase, teardownTestDatabase, clearDatabase, getApp };
