
import express from "express";
import mongoose from "mongoose";

const router = express.Router();

// Backend health check
router.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Medi Guru API is running!",
    service: "Medi Guru Backend",
    environment: process.env.NODE_ENV,
    timestamp: new Date().toISOString(),
  });
});

// MongoDB connection check
router.get("/database", (req, res) => {
  const connected = mongoose.connection.readyState === 1;

  res.status(connected ? 200 : 503).json({
    success: connected,
    database: "MongoDB Atlas",
    status: connected ? "Connected" : "Disconnected",
  });
});

export default router;
