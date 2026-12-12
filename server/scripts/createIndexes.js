const mongoose = require("mongoose");

// createIndexes is additive: it never drops indexes or changes existing data.
async function createIndexes(models, log = console.log) {
  for (const model of models) {
    await model.createIndexes();
    log(`Indexes checked: ${model.modelName}`);
  }
}

async function main() {
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required in server/.env or the environment.");

  const models = [
    require("../models/User"),
    require("../models/Crop"),
    require("../models/Contract"),
    require("../models/Order"),
    require("../models/DemoPayment"),
  ];
  try {
    // Disable automatic builds here so the explicit, sequential build is the only one run.
    await mongoose.connect(process.env.MONGO_URI, { autoIndex: false });
    await createIndexes(models);
    console.log("Database indexes are ready.");
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  require("dotenv").config();
  main().catch((error) => {
    console.error("Index creation failed:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { createIndexes, main };
