import express from "express";
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "crypto";
import { promisify } from "util";
import rateLimit from "express-rate-limit";
import User from "../models/User.js";
import AuthSession from "../models/AuthSession.js";
import { hashSessionToken } from "../middleware/requireAuth.js";

const router = express.Router();
router.use((req, res, next) => { res.setHeader("Cache-Control", "no-store"); next(); });
const scrypt = promisify(scryptCallback);
const SESSION_COOKIE = "mediguru_session";
const SESSION_DAYS = 7;
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: "draft-8", legacyHeaders: false, message: { success: false, message: "Too many attempts. Please try again after 15 minutes." } });

function cookieOptions() {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000 };
}
function publicUser(user) { return { id: String(user._id), name: user.name, email: user.email }; }
async function createLoginSession(user, res) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await AuthSession.create({ tokenHash: hashSessionToken(token), userId: user._id, expiresAt });
  res.cookie(SESSION_COOKIE, token, cookieOptions());
}
async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derived = await scrypt(password, salt, 64);
  return `${salt}:${Buffer.from(derived).toString("hex")}`;
}
async function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, key] = stored.split(":");
  const expected = Buffer.from(key, "hex");
  const actual = Buffer.from(await scrypt(password, salt, 64));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

router.get("/config", (req, res) => res.json({ success: true, googleClientId: process.env.GOOGLE_CLIENT_ID || "" }));

router.get("/me", async (req, res) => {
  try {
    const token = req.cookies?.[SESSION_COOKIE];
    if (!token) return res.status(401).json({ success: false, authenticated: false });
    const session = await AuthSession.findOne({ tokenHash: hashSessionToken(token), expiresAt: { $gt: new Date() } });
    if (!session) return res.status(401).json({ success: false, authenticated: false });
    const user = await User.findById(session.userId).select("name email");
    if (!user) return res.status(401).json({ success: false, authenticated: false });
    return res.json({ success: true, authenticated: true, user: publicUser(user) });
  } catch (error) {
    console.error("Auth session check failed:", error.message);
    return res.status(500).json({ success: false, message: "Unable to verify your session." });
  }
});

router.post("/register", authLimiter, async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (name.length < 2 || name.length > 80) return res.status(400).json({ success: false, message: "Please enter your name (2–80 characters)." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ success: false, message: "Please enter a valid email address." });
    if (password.length < 10 || password.length > 128) return res.status(400).json({ success: false, message: "Password must be at least 10 characters long." });
    if (await User.exists({ email })) return res.status(409).json({ success: false, message: "An account with this email already exists. Please sign in." });
    const user = await User.create({ name, email, passwordHash: await hashPassword(password) });
    await createLoginSession(user, res);
    return res.status(201).json({ success: true, message: "Account created successfully.", user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: "This email is already registered." });
    console.error("Registration error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to create your account right now." });
  }
});

router.post("/login", authLimiter, async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const user = await User.findOne({ email }).select("+passwordHash name email");
    if (!user || !(await verifyPassword(password, user.passwordHash))) return res.status(401).json({ success: false, message: "Incorrect email or password." });
    await createLoginSession(user, res);
    return res.json({ success: true, message: "Signed in successfully.", user: publicUser(user) });
  } catch (error) {
    console.error("Login error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to sign in right now." });
  }
});

router.post("/google", authLimiter, async (req, res) => {
  try {
    const credential = String(req.body?.credential || "");
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) return res.status(503).json({ success: false, message: "Google login is not configured yet. Use email and password for now." });
    if (!credential || credential.length > 10000) return res.status(400).json({ success: false, message: "Google sign-in token is missing or invalid." });

    // Google's tokeninfo endpoint verifies the signature and token metadata server-side.
    const verifyResponse = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, { signal: AbortSignal.timeout(10000) });
    if (!verifyResponse.ok) return res.status(401).json({ success: false, message: "Google sign-in could not be verified. Please try again." });
    const claims = await verifyResponse.json();
    if (claims.aud !== clientId || !["accounts.google.com", "https://accounts.google.com"].includes(claims.iss) || String(claims.email_verified) !== "true" || !claims.sub || !claims.email) {
      return res.status(401).json({ success: false, message: "Google account verification failed." });
    }

    let user = await User.findOne({ googleId: claims.sub });
    if (!user) {
      user = await User.findOne({ email: String(claims.email).toLowerCase() });
      if (user) {
        if (user.googleId && user.googleId !== claims.sub) return res.status(409).json({ success: false, message: "This email is linked to a different Google account." });
        user.googleId = claims.sub;
        if (!user.name) user.name = claims.name || "Medi Guru User";
        await user.save();
      } else {
        user = await User.create({ name: String(claims.name || "Medi Guru User").slice(0, 80), email: String(claims.email).toLowerCase(), googleId: claims.sub });
      }
    }
    await createLoginSession(user, res);
    return res.json({ success: true, message: "Signed in with Google.", user: publicUser(user) });
  } catch (error) {
    console.error("Google login error:", error.message);
    return res.status(502).json({ success: false, message: "Google sign-in is temporarily unavailable." });
  }
});

router.post("/logout", async (req, res) => {
  try {
    const token = req.cookies?.[SESSION_COOKIE];
    if (token) await AuthSession.deleteOne({ tokenHash: hashSessionToken(token) });
    res.clearCookie(SESSION_COOKIE, { ...cookieOptions(), maxAge: undefined });
    return res.json({ success: true, message: "Signed out successfully." });
  } catch (error) {
    console.error("Logout error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to sign out. Please try again." });
  }
});

export default router;
