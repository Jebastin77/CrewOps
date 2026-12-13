import { asyncHandler } from "../helpers/asyncHandler.js";
import { sendResponse } from "../helpers/responseHelper.js";
import { getDashboardMetrics } from "../services/metricsService.js";

// GET /api/dashboard/metrics. All values come from aggregation over real records.
export const getMetrics = asyncHandler(async (req, res) => {
  const metrics = await getDashboardMetrics();
  return sendResponse(res, 200, "Dashboard metrics retrieved", metrics);
});
