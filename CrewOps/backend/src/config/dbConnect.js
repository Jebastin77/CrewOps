import mongoose from "mongoose";

// Connects to MongoDB using MONGO_URI from the environment.
// Credentials are never logged: only the host and database name are shown.
export const dbConnect = async (uri = process.env.MONGO_URI) => {
  if (!uri) {
    throw new Error("MONGO_URI is not defined. Check src/config/config.env.");
  }

  mongoose.set("strictQuery", true);

  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
  });

  const safeTarget = `${conn.connection.host}/${conn.connection.name}`;
  if (process.env.NODE_ENV !== "production") {
    console.log(`[db] MongoDB connected: ${safeTarget}`);
  }
  return conn;
};

export const dbDisconnect = async () => {
  await mongoose.disconnect();
};
