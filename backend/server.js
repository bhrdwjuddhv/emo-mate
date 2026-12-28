import "dotenv/config";
import http from "http";
import mongoose from "mongoose";
import { Server } from "socket.io";

import app, {
  connectDB,
  recordListenerJoinedSession,
  recordSessionEnded,
} from "./config/app.js";
import initSocket from "./socket/socket.js";
import { getJwtSecret } from "./utils/auth.js";
import { corsOriginCheck } from "./utils/validation.js";

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: corsOriginCheck,
  },
});

app.set("io", io);
initSocket(io, {
  onListenerJoined: (info) => recordListenerJoinedSession(info),
  onSessionEnded: (info) => recordSessionEnded({ ...info, io }),
});

const PORT = Number(process.env.PORT) || 5000;

server.on("error", (err) => {
  console.error("Server error:", err.message);
  process.exit(1);
});

const shutdown = (signal) => {
  console.log(`${signal} received. Shutting down gracefully...`);
  io.close(() => {
    server.close(async () => {
      try {
        await mongoose.connection.close();
      } catch (err) {
        console.error("Error closing MongoDB connection:", err.message);
      }
      process.exit(0);
    });
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  console.error(
    "Unhandled promise rejection:",
    reason instanceof Error ? reason.message : reason
  );
});

const startServer = async () => {
  try {
    getJwtSecret();
    await connectDB();
    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (err) {
    console.error("Failed to start server:", err.message);
    process.exit(1);
  }
};

startServer();
