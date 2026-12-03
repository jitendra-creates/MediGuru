import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, default: null, select: false },
  googleId: { type: String, default: undefined, sparse: true, unique: true },
}, { timestamps: true });

export default mongoose.model("User", userSchema);
