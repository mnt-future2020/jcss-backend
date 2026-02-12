import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import { toNodeHandler } from "better-auth/node";
import { initAuth } from "./src/lib/auth.js";
import authRoutes from "./src/routes/auth.routes.js";
import newsletterRoutes from "./src/routes/newsletter.routes.js";

dotenv.config();

const app = express();
app.set("trust proxy", 1);
const PORT = process.env.PORT || 5000;

// CORS Configuration
const allowedOrigins = [
  process.env.FRONTEND_URL,
  "http://localhost:3000",
].filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Cookie"],
    exposedHeaders: ["Set-Cookie"],
  }),
);
// Request logging middleware
app.use((req, res, next) => {
  const start = Date.now();

  // Log when response finishes
  res.on("finish", () => {
    const duration = Date.now() - start;
    const statusColor =
      res.statusCode >= 500 ? "🔴" : res.statusCode >= 400 ? "🟡" : "🟢";
    const path = req.originalUrl || req.url;
    console.log(
      `${statusColor} ${res.statusCode} ${req.method} ${path} - ${duration}ms`,
    );
  });

  next();
});

app.use(cookieParser());

app.get("/", (req, res) => {
  res.send("PrintEmporium Backend is running");
});

// Handle unexpected POST to root (likely from browser extensions or tools)
app.post("/", (req, res) => {
  res.status(200).json({ message: "PrintEmporium API - Use /api/* endpoints" });
});
// Connect to MongoDB (cached for serverless)
let isConnected = false;
const connectDB = async () => {
  if (isConnected) return;
  const conn = await mongoose.connect(process.env.MONGODB_URI, {
    dbName: "jcss",
  });
  isConnected = true;
  console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
};

// Initialize auth and routes
let isInitialized = false;
const initApp = async () => {
  await connectDB();
  if (isInitialized) return;

  const auth = initAuth();
  app.use("/api/auth", toNodeHandler(auth));
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ limit: "10mb", extended: true }));
  app.use("/api/auth", authRoutes);
  app.use("/api/newsletters", newsletterRoutes);

  isInitialized = true;
};

// For Vercel: initialize on every request (cached via flags above)
app.use(async (req, res, next) => {
  await initApp();
  next();
});

// For local development: start listening
if (process.env.NODE_ENV !== "production") {
  initApp().then(() => {
    app.listen(PORT, () => {
      console.log(`\n🚀 Server running on port ${PORT}`);
      console.log(`📍 API: http://localhost:${PORT}`);
    });
  }).catch((err) => {
    console.error("❌ Failed to start server:", err);
    process.exit(1);
  });
}

// Export for Vercel serverless
export default app;
