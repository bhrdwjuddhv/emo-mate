import mongoose from "mongoose";

export const REPORT_REASONS = [
  "Harassment",
  "Inappropriate content",
  "Unsafe advice",
  "Spam or scam",
  "Privacy violation",
  "Other",
];

const reportSchema = new mongoose.Schema({
  reason: {
    type: String,
    required: true,
    enum: REPORT_REASONS,
  },
  details: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: "",
  },
  roomId: {
    type: String,
    trim: true,
    maxlength: 128,
  },
  listenerId: {
    type: String,
    trim: true,
    maxlength: 128,
  },
  reporterId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
  },
  status: {
    type: String,
    enum: ["open", "reviewed", "resolved"],
    default: "open",
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

export default mongoose.model("Report", reportSchema);
