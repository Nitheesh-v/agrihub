const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const { corsOptions } = require("./config/cors");
const routes = require("./routes");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");
const { env } = require("./config/env");

/**
 * Build the Express app.
 *
 * Kept separate from `server.js` so tests can import the app and drive it with
 * supertest without binding a port or opening a database connection.
 */
const createApp = () => {
  const app = express();

  app.set("trust proxy", 1);

  app.use(helmet());
  app.use(cors(corsOptions));

  // A JSON body limit stops a caller from streaming gigabytes into memory.
  app.use(express.json({ limit: "100kb" }));
  app.use(express.urlencoded({ extended: false, limit: "100kb" }));

  app.get("/", (req, res) => {
    res.json({ success: true, message: "AgriHub API", docs: "/api/health" });
  });

  app.use("/api", routes);

  app.use(notFound);
  app.use(errorHandler);

  // Surface unhandled rejections in development instead of swallowing them.
  if (!env.isProduction) {
    app.use((err, req, res, next) => next(err));
  }

  return app;
};

module.exports = createApp;
