import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "path";
import { fileURLToPath } from "url";

import connectDB from "./config/database.js";
import healthRoutes from "./routes/health.routes.js";

dotenv.config();

const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 5000;

app.use(helmet());

app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:5000",
}));

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

app.use("/api", apiLimiter);

app.use(express.static(path.join(__dirname, "../public")));

app.use("/api/health", healthRoutes);

app.get("/api", (req, res) => {
  res.json({
    success: true,
    message: "Welcome to Medi Guru API",
    version: "1.0.0",
  });
});

app.use("/api", (req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
  });
});

const startServer = async () => {
  try {
    await connectDB();

    const server = app.listen(PORT, () => {
      console.log("--------------------------------");
      console.log("Medi Guru Server Started!");
      console.log(`Local: http://localhost:${PORT}`);
      console.log(`API: http://localhost:${PORT}/api`);
      console.log("--------------------------------");
    });

    const shutdown = async () => {
      console.log("Shutting down server...");

      server.close(async () => {
        await mongooseDisconnect();
        process.exit(0);
      });
    };

    const mongooseDisconnect = async () => {
      const mongoose = await import("mongoose");
      await mongoose.default.disconnect();
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);

  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();