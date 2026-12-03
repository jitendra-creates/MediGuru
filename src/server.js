
import "dotenv/config";

import express from "express";
import reportRoutes from "./routes/report.routes.js";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "path";
import { fileURLToPath } from "url";

import connectDB from "./config/database.js";
import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./routes/auth.routes.js";

const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 5050;

app.set("trust proxy", process.env.NODE_ENV === "production" ? 1 : false);

app.use(helmet({
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "https://accounts.google.com/gsi/client"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://accounts.google.com", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "https://accounts.google.com", "https://oauth2.googleapis.com"],
      frameSrc: ["https://accounts.google.com"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
    },
  },
}));

// Small cookie parser (avoids storing session tokens in browser JavaScript).
app.use((req, res, next) => {
  req.cookies = {};
  const cookieHeader = req.headers.cookie || "";
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    try { req.cookies[key] = decodeURIComponent(value); } catch { req.cookies[key] = value; }
  }
  next();
});

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5050",
    credentials: true,
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// Reject cross-origin state-changing requests. SameSite cookies provide an additional layer.
app.use((req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && req.headers.origin) {
    try {
      const origin = new URL(req.headers.origin).origin;
      const expected = new URL(process.env.CLIENT_URL || `http://localhost:${PORT}`).origin;
      if (origin !== expected) return res.status(403).json({ success: false, message: "Cross-origin request blocked." });
    } catch {
      return res.status(403).json({ success: false, message: "Invalid request origin." });
    }
  }
  next();
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

app.use("/api", apiLimiter);

app.use(express.static(path.join(__dirname, "../public")));

app.use("/api/auth", authRoutes);
app.use("/api/health", healthRoutes);
app.use("/api/reports", reportRoutes);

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
        const mongoose = await import("mongoose");
        await mongoose.default.disconnect();
        process.exit(0);
      });
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();