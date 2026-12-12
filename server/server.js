const express = require("express");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/db");
const Order = require("./models/Order");
const DemoPayment = require("./models/DemoPayment");
const app = express();

// Set only to the exact number of trusted reverse proxies in the deployment.
if (process.env.TRUST_PROXY_HOPS) {
  const hops = Number(process.env.TRUST_PROXY_HOPS);
  if (!Number.isInteger(hops) || hops < 0) throw new Error("TRUST_PROXY_HOPS must be a non-negative integer");
  app.set("trust proxy", hops);
}

app.use(cors());
app.use(express.json());
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/test", require("./routes/testRoutes"));
app.use("/api/contracts", require("./routes/contractRoutes"));
app.use("/api/crops", require("./routes/cropRoutes"));
app.use("/api/orders", require("./routes/orderRoutes"));
app.use("/api/payment", require("./routes/paymentRoutes"));
app.get("/", (_req, res) => res.send("API running..."));

const start = async () => {
  try {
    await connectDB();
    // Fail closed if the retry-protection index cannot be created.
    await Order.createIndexes();
    await DemoPayment.createIndexes();
    const port = process.env.PORT || 5000;
    app.listen(port, () => console.log(`Server running on ${port}`));
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

start();
