import "dotenv/config";
import mongoose from "mongoose";
import { createApp } from "./app.js";

const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/motobond";
const port = Number(process.env.PORT) || 5000;

await mongoose.connect(uri);
console.log(`MongoDB connected: ${mongoose.connection.name}`);
createApp().listen(port, () => console.log(`Motobond Industries API listening on http://localhost:${port}/api`));
