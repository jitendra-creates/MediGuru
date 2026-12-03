
import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { randomUUID } from "crypto";
import { fileURLToPath } from "url";
import mongoose from "mongoose";

import Report from "../models/Report.js";
import { analyzeMedicalReport } from "../services/gemini.service.js";
import requireAuth from "../middleware/requireAuth.js";

const router = express.Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const uploadDirectory = path.resolve(
  __dirname,
  "../../uploads/reports"
);

fs.mkdirSync(uploadDirectory, { recursive: true });

const allowedTypes = [
  "application/pdf",
  "image/jpeg",
  "image/png",
];

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDirectory);
  },

  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    cb(null, `${randomUUID()}${extension}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },

  fileFilter: (req, file, cb) => {
    if (!allowedTypes.includes(file.mimetype)) {
      return cb(
        new Error("Only PDF, JPG and PNG files are allowed.")
      );
    }

    cb(null, true);
  },
});

// ========================================
// NEARBY DOCTORS — OPENSTREETMAP
// GET /api/reports/nearby
// ========================================

function calculateDistance(lat1, lon1, lat2, lon2) {
  const toRad = (value) => (value * Math.PI) / 180;
  const earthRadius = 6371;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return earthRadius * 2 *
    Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}


router.get("/nearby", async (req, res) => {
  try {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const specialty = String(req.query.specialty || "")
      .toLowerCase()
      .trim();

    const apiKey = process.env.GEOAPIFY_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        success: false,
        message: "Geoapify API key is not configured.",
      });
    }

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 || lat > 90 ||
      lon < -180 || lon > 180
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid location coordinates.",
      });
    }

    // Map requested specialist to Geoapify categories
    const specialtyMap = {
      cardiologist: "healthcare.clinic_or_praxis.cardiology",
      cardiology: "healthcare.clinic_or_praxis.cardiology",
      dermatologist: "healthcare.clinic_or_praxis.dermatology",
      dermatology: "healthcare.clinic_or_praxis.dermatology",
      endocrinologist: "healthcare.clinic_or_praxis.endocrinology",
      endocrinology: "healthcare.clinic_or_praxis.endocrinology",
      pulmonologist: "healthcare.clinic_or_praxis.pulmonology",
      pulmonology: "healthcare.clinic_or_praxis.pulmonology",
      pediatrician: "healthcare.clinic_or_praxis.paediatrics",
      paediatrics: "healthcare.clinic_or_praxis.paediatrics",
      orthopaedics: "healthcare.clinic_or_praxis.orthopaedics",
      gynaecologist: "healthcare.clinic_or_praxis.gynaecology",
      psychiatrist: "healthcare.clinic_or_praxis.psychiatry",
      general: "healthcare.clinic_or_praxis.general",
    };

    const requestedCategory = specialtyMap[specialty];

    // Search healthcare facilities within exactly 8 km
    const params = new URLSearchParams({
      categories: "healthcare",
      filter: `circle:${lon},${lat},8000`,
      bias: `proximity:${lon},${lat}`,
      limit: "50",
      lang: "en",
      apiKey,
    });

    const response = await fetch(
      `https://api.geoapify.com/v2/places?${params.toString()}`,
      {
        headers: {
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(20000),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();

      console.error(
        "Geoapify error:",
        response.status,
        errorText.slice(0, 500)
      );

      return res.status(502).json({
        success: false,
        message: "Nearby healthcare search is temporarily unavailable.",
      });
    }

    const data = await response.json();

    const doctors = (data.features || [])
      .map((feature) => {
        const p = feature.properties || {};
        const coordinates = feature.geometry?.coordinates || [];

        const placeLon = Number(p.lon ?? coordinates[0]);
        const placeLat = Number(p.lat ?? coordinates[1]);

        if (
          !Number.isFinite(placeLat) ||
          !Number.isFinite(placeLon)
        ) {
          return null;
        }

        const distance =
          Number(p.distance) ||
          calculateDistance(lat, lon, placeLat, placeLon) * 1000;

        if (distance > 8000) return null;

        const categories = p.categories || [];
        const relevant = requestedCategory
          ? categories.some((category) =>
              category === requestedCategory ||
              category.startsWith(requestedCategory + ".")
            )
          : false;

        const raw = p.datasource?.raw || {};

        return {
          id: p.place_id || `${placeLat}-${placeLon}`,
          name: p.name || p.address_line1 || "Healthcare facility",
          type: categories.includes("healthcare.hospital")
            ? "Hospital"
            : "Clinic / Healthcare facility",
          specialty: relevant
            ? specialty
            : "Not specified",
          distanceKm: Number((distance / 1000).toFixed(2)),
          address: p.formatted || "Address not available",
          phone: raw.phone || raw["contact:phone"] || null,
          website: raw.website || raw["contact:website"] || null,
          latitude: placeLat,
          longitude: placeLon,
          categories,
          relevance: relevant ? "relevant" : "general",
          mapsUrl:
            `https://www.google.com/maps/dir/?api=1&destination=${placeLat},${placeLon}`,
        };
      })
      .filter(Boolean)
      .sort((a, b) => {
        if (a.relevance !== b.relevance) {
          return a.relevance === "relevant" ? -1 : 1;
        }
        return a.distanceKm - b.distanceKm;
      })
      .slice(0, 30);

    return res.json({
      success: true,
      radiusKm: 8,
      count: doctors.length,
      specialty: specialty || "General healthcare",
      doctors,
      source: "Geoapify",
      message: doctors.length
        ? "Nearby healthcare facilities found."
        : "No mapped healthcare facilities found within 8 km.",
    });

  } catch (error) {
    console.error("Geoapify nearby error:", error);

    return res.status(503).json({
      success: false,
      message: "Unable to find nearby healthcare facilities.",
    });
  }
});


// All patient report endpoints below require an authenticated owner.
router.use(requireAuth);

// ========================================
// 1. UPLOAD REPORT
// POST /api/reports/upload
// ========================================

router.post("/upload", (req, res) => {
  upload.single("report")(req, res, async (error) => {
    if (error) {
      const message =
        error.code === "LIMIT_FILE_SIZE"
          ? "File size must be 10 MB or less."
          : error.message;

      return res.status(400).json({
        success: false,
        message,
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a report file.",
      });
    }

    try {
      const report = await Report.create({
        userId: req.user._id,
        originalName: req.file.originalname,
        storedName: req.file.filename,
        fileType: req.file.mimetype,
        fileSize: req.file.size,
        storagePath: req.file.path,
      });

      return res.status(201).json({
        success: true,
        message: "Report uploaded successfully.",
        report: {
          id: report._id,
          name: report.originalName,
          type: report.fileType,
          size: report.fileSize,
          status: report.status,
          uploadedAt: report.createdAt,
        },
      });
    } catch (dbError) {
      fs.unlink(req.file.path, () => {});

      console.error("Report database error:", dbError);

      return res.status(500).json({
        success: false,
        message: "Unable to save report. Please try again.",
      });
    }
  });
});

// ========================================
// 2. GET ALL REPORTS
// GET /api/reports
// ========================================

router.get("/", async (req, res) => {
  try {
    const reports = await Report.find({ userId: req.user._id })
      .select("-storagePath -storedName")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.json({
      success: true,
      count: reports.length,

      reports: reports.map((report) => ({
        id: report._id,
        name: report.originalName,
        type: report.fileType,
        size: report.fileSize,
        status: report.status,
        uploadedAt: report.createdAt,
        analysis: report.analysis || null,
        analysisLanguage: report.analysisLanguage || "en",
        analyzedAt: report.analyzedAt || null,
        analysisError: report.analysisError || null,
      })),
    });
  } catch (error) {
    console.error("Fetch reports error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch reports.",
    });
  }
});

// ========================================
// 3. ANALYZE REPORT WITH GEMINI AI
// POST /api/reports/:id/analyze
// ========================================

// ========================================
// 3. PREVIEW UPLOADED REPORT
// GET /api/reports/:id/file
// ========================================

router.get("/:id/file", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid report ID.",
      });
    }

    const report = await Report.findOne({ _id: id, userId: req.user._id });

    if (!report) {
      return res.status(404).json({
        success: false,
        message: "Report not found.",
      });
    }

    const resolvedFilePath = path.resolve(report.storagePath);
    if (path.dirname(resolvedFilePath) !== uploadDirectory) {
      return res.status(400).json({ success: false, message: "Invalid report storage location." });
    }

    if (!fs.existsSync(resolvedFilePath)) {
      return res.status(404).json({
        success: false,
        message: "Uploaded report file is missing.",
      });
    }

    res.setHeader("Content-Type", report.fileType);
    res.setHeader(
      "Content-Disposition",
      `inline; filename*=UTF-8''${encodeURIComponent(report.originalName)}`
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");

    return res.sendFile(resolvedFilePath, error => {
      if (error && !res.headersSent) {
        console.error("Report preview error:", error);
        res.status(500).json({
          success: false,
          message: "Unable to preview this report.",
        });
      }
    });

  } catch (error) {
    console.error("Report preview error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to preview this report.",
    });
  }
});


// ========================================
// 4. DELETE REPORT
// DELETE /api/reports/:id
// ========================================

router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid report ID.",
      });
    }

    const report = await Report.findOne({ _id: id, userId: req.user._id });

    if (!report) {
      return res.status(404).json({
        success: false,
        message: "Report not found.",
      });
    }

    if (report.status === "processing") {
      return res.status(409).json({
        success: false,
        message: "This report is currently being analyzed. Please try again later.",
      });
    }

    const filePath = path.resolve(report.storagePath);
    if (path.dirname(filePath) !== uploadDirectory) {
      return res.status(400).json({ success: false, message: "Invalid report storage location." });
    }

    await Report.deleteOne({ _id: id, userId: req.user._id });

    // Remove the uploaded file from disk.
    try {
      await fs.promises.unlink(filePath);
    } catch (fileError) {
      if (fileError.code !== "ENOENT") {
        console.error("Report file cleanup error:", fileError);
      }
    }

    return res.json({
      success: true,
      message: "Report deleted successfully.",
      deletedId: id,
    });

  } catch (error) {
    console.error("Delete report error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete this report. Please try again.",
    });
  }
});

router.post("/:id/analyze", async (req, res) => {
  let report;

  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid report ID.",
      });
    }

    report = await Report.findOne({ _id: id, userId: req.user._id });

    if (!report) {
      return res.status(404).json({
        success: false,
        message: "Report not found.",
      });
    }

    if (report.status === "processing") {
      return res.status(409).json({
        success: false,
        message: "This report is already being analyzed.",
      });
    }

    if (!fs.existsSync(report.storagePath)) {
      return res.status(404).json({
        success: false,
        message: "The uploaded report file could not be found.",
      });
    }

    const language = req.body?.language === "hi" ? "hi" : "en";

    report.status = "processing";
    report.analysisError = null;
    await report.save();

    const analysis = await analyzeMedicalReport({
      filePath: report.storagePath,
      mimeType: report.fileType,
      language,
    });

    report.analysis = analysis;
    report.analysisLanguage = language;
    report.analyzedAt = new Date();
    report.status = "completed";
    report.analysisError = null;

    await report.save();

    return res.json({
      success: true,
      message: "Report analyzed successfully.",

      report: {
        id: report._id,
        name: report.originalName,
        status: report.status,
        analysisLanguage: report.analysisLanguage,
        analyzedAt: report.analyzedAt,
        analysis: report.analysis,
      },
    });
  } catch (error) {
    console.error("Report analysis error:", error);

    if (report) {
      try {
        report.status = "failed";
        report.analysisError = error.message || "Analysis failed.";
        await report.save();
      } catch (saveError) {
        console.error("Could not update report status:", saveError);
      }
    }

    return res.status(500).json({
      success: false,
      message: "Unable to analyze this report. Please try again.",
    });
  }
});

export default router;
