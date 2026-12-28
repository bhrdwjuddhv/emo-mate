import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    minlength: 3,
    maxlength: 30,
    unique: true
  },
  password: { 
    type: String, 
    required: true 
  },
  role: {
    type: String,
    enum: ["user"],
    default: "user"
  },
  favoriteListeners: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Listener",
    },
  ],
  createdAt: { 
    type: Date, 
    default: Date.now 
  }
});

export default mongoose.model("User", userSchema);