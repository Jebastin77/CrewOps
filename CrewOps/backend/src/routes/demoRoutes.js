import { Router } from "express";
import { listDemoPresets, simulateDemoAlert } from "../controllers/webhookController.js";
import { protect } from "../middleware/auth.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { validateDemoAlert } from "../validators/webhookValidator.js";

const router = Router();

router.use(protect);

router.get("/presets", listDemoPresets);
router.post("/alerts", validateRequest(validateDemoAlert), simulateDemoAlert);

export default router;
