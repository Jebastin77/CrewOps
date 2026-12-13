import { Router } from "express";
import { getMetrics } from "../controllers/dashboardController.js";
import { protect } from "../middleware/auth.js";

const router = Router();

router.get("/metrics", protect, getMetrics);

export default router;
