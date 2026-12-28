import mongoose from "mongoose";

const pushSubscriptionSchema = new mongoose.Schema({
  listenerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Listener",
    required: true,
    index: true,
  },
  endpoint: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    maxlength: 1024,
  },
  keys: {
    p256dh: {
      type: String,
      required: true,
      trim: true,
      maxlength: 256,
    },
    auth: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
    },
  },
  userAgent: {
    type: String,
    trim: true,
    maxlength: 300,
    default: "",
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

export default mongoose.model("PushSubscription", pushSubscriptionSchema);
