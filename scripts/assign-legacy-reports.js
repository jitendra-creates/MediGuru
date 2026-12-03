import "dotenv/config";
import mongoose from "mongoose";
import User from "../src/models/User.js";
import Report from "../src/models/Report.js";

const email = String(process.argv[2] || "").trim().toLowerCase();
if (!email) {
  console.error("Usage: npm run migrate:legacy-reports -- your-account@email.com");
  process.exit(1);
}

try {
  await mongoose.connect(process.env.MONGODB_URI);
  const user = await User.findOne({ email });
  if (!user) throw new Error(`No Medi Guru account found for ${email}. Create/sign in to your account first.`);
  const result = await Report.updateMany(
    { $or: [{ userId: { $exists: false } }, { userId: null }] },
    { $set: { userId: user._id } }
  );
  console.log(`Assigned ${result.modifiedCount} previously unowned report(s) to ${user.email}.`);
} catch (error) {
  console.error("Legacy report migration failed:", error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
