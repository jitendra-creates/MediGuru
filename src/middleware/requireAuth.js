import { createHash } from "crypto";
import AuthSession from "../models/AuthSession.js";
import User from "../models/User.js";

export function hashSessionToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export default async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.mediguru_session;
    if (!token) {
      return res.status(401).json({ success: false, message: "Please sign in to continue.", code: "AUTH_REQUIRED" });
    }

    const session = await AuthSession.findOne({ tokenHash: hashSessionToken(token), expiresAt: { $gt: new Date() } });
    if (!session) {
      res.clearCookie("mediguru_session", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
      return res.status(401).json({ success: false, message: "Your session has expired. Please sign in again.", code: "AUTH_REQUIRED" });
    }

    const user = await User.findById(session.userId).select("name email").lean();
    if (!user) {
      await AuthSession.deleteOne({ _id: session._id });
      return res.status(401).json({ success: false, message: "Please sign in again.", code: "AUTH_REQUIRED" });
    }

    req.user = user;
    req.authSession = session;
    next();
  } catch (error) {
    next(error);
  }
}
