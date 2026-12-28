import mongoose from "mongoose";

export const PAYMENT_ORDER_STATUSES = [
  "created",
  "signature_verified",
  "paid",
  "failed",
  "refunded",
];

const paymentOrderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },
    planId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 100,
    },
    currency: {
      type: String,
      default: "INR",
      maxlength: 10,
    },
    razorpayOrderId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 128,
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
      maxlength: 128,
      default: "",
    },
    status: {
      type: String,
      enum: PAYMENT_ORDER_STATUSES,
      default: "created",
    },
    entitlementGranted: {
      type: Boolean,
      default: false,
    },
    verifiedVia: {
      type: String,
      enum: ["webhook", ""],
      default: "",
    },
    webhookEventId: {
      type: String,
      trim: true,
      maxlength: 128,
      default: "",
    },
    paidAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

export default mongoose.model("PaymentOrder", paymentOrderSchema);
