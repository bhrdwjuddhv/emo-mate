import mongoose from "mongoose";

export const FEEDBACK_EXPERIENCES = [
  "Excellent",
  "Good",
  "Average",
  "Not so good",
];

export const FEEDBACK_FEELINGS = [
  "Yes, much better",
  "A little better",
  "No change",
];

const feedbackSchema = new mongoose.Schema({
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5,
  },
  experience: {
    type: String,
    enum: [...FEEDBACK_EXPERIENCES, ""],
    default: "",
  },
  feeling: {
    type: String,
    enum: [...FEEDBACK_FEELINGS, ""],
    default: "",
  },
  likedMost: {
    type: [String],
    default: [],
    validate: {
      validator: (items) =>
        Array.isArray(items) &&
        items.length <= 10 &&
        items.every((item) => typeof item === "string" && item.length <= 60),
      message: "likedMost must contain at most 10 short items",
    },
  },
  thoughts: {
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
    type: mongoose.Schema.Types.ObjectId,
    ref: "Listener",
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

export default mongoose.model("Feedback", feedbackSchema);
