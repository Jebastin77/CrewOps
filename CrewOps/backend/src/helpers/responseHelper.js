import { ApiResponse } from "../utils/ApiResponse.js";

// Sends a standardized success response.
export const sendResponse = (res, statusCode, message, data = null) => {
  const body = new ApiResponse(statusCode, message, data);
  return res.status(statusCode).json(body.toJSON());
};
