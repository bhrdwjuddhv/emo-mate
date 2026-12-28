import mongoose from "mongoose";

export const LISTENER_AVAILABILITIES = ["online", "busy", "offline"];

const listenerSchema = new mongoose.Schema({
  fullname: {
    type: String,
    required: true,
    trim: true,
    minlength: 3,
    maxlength: 100,
  },

  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    unique: true,
  },

  password: {
    type: String,
    required: true,
  },

  role: {
    type: String,
    enum: ["listener"],
    default: "listener",
  },

  status: {
    type: String,
    enum: ["pending", "approved", "rejected"],
    default: "pending",
  },

  availability: {
    type: String,
    enum: LISTENER_AVAILABILITIES,
    default: "offline",
  },

  age: {
    type: Number,
    min: 18,
    max: 100,
  },

  languages: {
    type: [String],
    default: [],
  },

  hours: {
    type: String,
    trim: true,
    maxlength: 40,
  },

  mode: {
    type: [String],
    default: [],
  },

  experience: {
    type: String,
    trim: true,
    maxlength: 100,
  },

  comfortAreas: {
    type: [String],
    default: [],
  },

  whyListener: {
    type: String,
    trim: true,
    maxlength: 1000,
  },

  responseStyle: {
    type: String,
    trim: true,
    maxlength: 1000,
  },

  ethicsAccepted: {
    type: Boolean,
    default: false,
  },

  bio: {
    type: String,
    trim: true,
    maxlength: 500,
  },

  trainingCompleted: {
    type: Boolean,
    default: false,
  },

  isActive: {
    type: Boolean,
    default: true,
  },

  lastActiveAt: {
    type: Date,
    default: Date.now,
  },

  resetPasswordTokenHash: {
    type: String,
    select: false,
  },

  resetPasswordExpiresAt: {
    type: Date,
    select: false,
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

export default mongoose.model("Listener", listenerSchema);
