import jwt from "jsonwebtoken";

// Signs a JWT containing only the user id. Secret and expiry come from env.
export const generateToken = (userId) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }
  return jwt.sign({ id: String(userId) }, secret, {
    algorithm: "HS256",
    expiresIn: process.env.JWT_EXPIRES_IN || "1d",
  });
};
