import { rateLimit } from "express-rate-limit";

// Limits authentication attempts per IP. Disabled under NODE_ENV=test so the
// test suite is not throttled.
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  message: { success: false, message: "Too many attempts. Please try again later." },
});
