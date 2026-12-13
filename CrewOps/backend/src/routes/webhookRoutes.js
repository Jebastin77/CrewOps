import { Router } from "express";
import { receiveAlert, receiveUptimeKumaNotification } from "../controllers/webhookController.js";
import { webhookAuth } from "../middleware/webhookAuth.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { validateWebhookPayload } from "../validators/webhookValidator.js";
import { validateUptimeKumaPayload } from "../validators/uptimeKumaValidator.js";
import { logUptimeKuma, uptimeKumaLogContext } from "../helpers/uptimeKumaLogging.js";

const router = Router();

router.post("/alerts", webhookAuth, validateRequest(validateWebhookPayload), receiveAlert);
router.post(
  "/uptime-kuma",
  webhookAuth,
  validateRequest(validateUptimeKumaPayload, "body", (req, errors) => {
    logUptimeKuma("warn", {
      ...uptimeKumaLogContext(req.body),
      outcome: "INVALID_PAYLOAD",
      invalidFields: errors.map(({ field }) => field),
      httpStatus: 422,
    });
  }),
  receiveUptimeKumaNotification
);

export default router;
