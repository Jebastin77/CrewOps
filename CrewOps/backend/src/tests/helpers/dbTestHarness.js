import mongoose from "mongoose";

// Database tests run only when RUN_DB_TESTS=true AND MONGO_TEST_URI points at an
// isolated database whose name contains "test". This prevents destructive
// clean-up from ever touching a development or production database.
export const DB_TESTS_ENABLED = process.env.RUN_DB_TESTS === "true" && Boolean(process.env.MONGO_TEST_URI);

export const assertSafeTestDatabase = (uri) => {
  const dbName = new URL(uri.replace(/^mongodb(\+srv)?:\/\//, "http://")).pathname.replace("/", "");
  if (!/test/i.test(dbName)) {
    throw new Error(`Refusing to run destructive tests against database "${dbName}". Use a database name containing "test".`);
  }
};

export const connectTestDb = async () => {
  assertSafeTestDatabase(process.env.MONGO_TEST_URI);
  await mongoose.connect(process.env.MONGO_TEST_URI, { serverSelectionTimeoutMS: 5000 });
};

export const clearTestDb = async () => {
  const collections = mongoose.connection.collections;
  for (const name of Object.keys(collections)) {
    await collections[name].deleteMany({});
  }
};

export const disconnectTestDb = async () => {
  await mongoose.disconnect();
};
