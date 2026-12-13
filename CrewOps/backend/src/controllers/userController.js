import User from "../models/userModel.js";
import { ApiError } from "../utils/ApiError.js";
import { generateToken } from "../utils/generateToken.js";
import { asyncHandler } from "../helpers/asyncHandler.js";
import { sendResponse } from "../helpers/responseHelper.js";

export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await User.exists({ email: normalizedEmail });
  if (existing) {
    throw new ApiError(409, "Email is already registered");
  }

  const user = await User.createWithPassword({ name: name.trim(), email: normalizedEmail, password });
  const token = generateToken(user._id);
  return sendResponse(res, 201, "Registration successful", { token, user: user.toJSON() });
});

export const login = asyncHandler(async (req, res) => {
  const user = await User.authenticate(req.body.email, req.body.password);
  const token = generateToken(user._id);
  return sendResponse(res, 200, "Login successful", { token, user: user.toJSON() });
});

export const getProfile = asyncHandler(async (req, res) => {
  return sendResponse(res, 200, "Profile retrieved", { user: req.user });
});
