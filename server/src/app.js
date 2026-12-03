import cors from "cors";
import express from "express";
import mongoose from "mongoose";
import routes from "./routes.js";
import { ApiError } from "./rules.js";

export function createApp({ corsOrigin = process.env.CORS_ORIGIN } = {}) {
  const app = express();
  const origins = (corsOrigin || "").split(",").map((o) => o.trim()).filter(Boolean);
  app.use(cors(origins.length ? { origin: origins } : undefined));
  app.use(express.json({ limit: "200kb" }));
  app.use("/api", routes);
  app.use("/api", (_req, res) => res.status(404).json({ message: "Endpoint not found." }));

  // Consistent `{ message }` error responses, which the frontend shows to users.
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof ApiError) return res.status(err.status).json({ message: err.message });
    if (err instanceof mongoose.Error.ValidationError) return res.status(400).json({ message: Object.values(err.errors)[0]?.message || "Invalid data." });
    if (err?.code === 11000) return res.status(409).json({ message: "A record with this value already exists." });
    if (err?.type === "entity.parse.failed") return res.status(400).json({ message: "Malformed JSON body." });
    console.error(err);
    res.status(500).json({ message: "Something went wrong on the server. Please try again." });
  });
  return app;
}
