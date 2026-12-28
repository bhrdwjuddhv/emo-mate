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
  isPriority: {
    type: Boolean,
    default: false,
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
  preferredListenerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Listener",
  },
  preferredListenerName: {
    type: String,
    trim: true,
    maxlength: 100,
  },
  claimedAt: {
    type: Date,
  },
  listenerJoinedAt: {
    type: Date,
  },
  timeToListenerJoinSec: {
    type: Number,
    min: 0,
  },
  endedAt: {
    type: Date,
  },
  completedAt: {
    type: Date,
  },
  durationSec: {
    type: Number,
    min: 0,
  },
  rating: {
    type: Number,
    min: 1,
    max: 5,
  },
  endedBy: {
    type: String,
    enum: ["user", "listener", "system", ""],
    default: "",
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

roomRequestSchema.index({ userId: 1, createdAt: -1 });
roomRequestSchema.index({ claimedBy: 1, createdAt: -1 });
roomRequestSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model("RoomRequest", roomRequestSchema);
