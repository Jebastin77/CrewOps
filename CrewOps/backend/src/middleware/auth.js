import jwt from "jsonwebtoken";
import User from "../models/userModel.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../helpers/asyncHandler.js";

// Protects routes: requires "Authorization: Bearer <token>".
// jsonwebtoken errors (invalid / expired) are mapped by middleware/error.js.
export const protect = asyncHandler(async (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || "").split(" ");
  if (scheme !== "Bearer" || !token) {
    throw new ApiError(401, "Authentication required");
  }

  const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });

  const user = await User.findById(payload.id).select("name email");
  if (!user) {
    throw new ApiError(401, "Authentication required");
  }

  // Only safe fields are attached. passwordHash is never selected.
  req.user = { id: user._id.toString(), name: user.name, email: user.email };
  next();
});
