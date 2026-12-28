import mongoose from "mongoose";

export const ROOM_REQUEST_STATUSES = [
  "waiting",
  "claimed",
  "completed",
  "cancelled",
];

const roomRequestSchema = new mongoose.Schema({
  roomId: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    maxlength: 128,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
  },
  callerName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 50,
  },
  topic: {
    type: String,
    trim: true,
    maxlength: 60,
    default: "Just vent",
  },
  language: {
    type: String,
    trim: true,
    maxlength: 40,
    default: "English",
  },
  status: {
    type: String,
    enum: ROOM_REQUEST_STATUSES,
    default: "waiting",
  },
  claimedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Listener",
  },
  claimedByName: {
    type: String,
    trim: true,
    maxlength: 100,
  },
  claimedAt: {
    type: Date,
  },
  completedAt: {
    type: Date,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

export default mongoose.model("RoomRequest", roomRequestSchema);
