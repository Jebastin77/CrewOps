import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

// Load env vars BEFORE importing modules that read process.env.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "src/config/config.env") });

const { default: app } = await import("./src/app.js");
const { dbConnect } = await import("./src/config/dbConnect.js");

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || "0.0.0.0";

const start = async () => {
  try {
    await dbConnect();
    app.listen(PORT, HOST, () => {
      console.log(`[server] CrewOps API listening on ${HOST}:${PORT}`);
    });
  } catch (err) {
    const code = typeof err.code === "string" || typeof err.code === "number" ? err.code : "unknown";
    console.error(`[server] Failed to start: ${err.name} (code=${code})`);
    process.exit(1);
  }
};

start();
