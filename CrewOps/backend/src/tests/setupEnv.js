// Test-only environment defaults. Real secrets are never read in tests.
process.env.NODE_ENV = process.env.NODE_ENV || "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-only-jwt-secret-do-not-use";
process.env.JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "1d";
process.env.WEBHOOK_API_KEY = process.env.WEBHOOK_API_KEY || "test-only-webhook-key";
process.env.CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
process.env.DEMO_USER_PASSWORD = process.env.DEMO_USER_PASSWORD || "TestDemo123";
