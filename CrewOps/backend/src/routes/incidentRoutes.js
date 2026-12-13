import { Router } from "express";
import {
  addComment,
  assignToMe,
  getIncident,
  listIncidents,
  updateIncidentStatus,
} from "../controllers/incidentController.js";
import { protect } from "../middleware/auth.js";
import { validateRequest } from "../middleware/validateRequest.js";
import {
  validateAssign,
  validateComment,
  validateIncidentQuery,
  validateObjectIdParam,
  validateStatusUpdate,
} from "../validators/incidentValidator.js";

const router = Router();

router.use(protect);

router.get("/", validateRequest(validateIncidentQuery, "query"), listIncidents);
router.get("/:id", validateRequest(validateObjectIdParam, "params"), getIncident);
router.patch(
  "/:id/status",
  validateRequest(validateObjectIdParam, "params"),
  validateRequest(validateStatusUpdate),
  updateIncidentStatus
);
router.patch(
  "/:id/assign",
  validateRequest(validateObjectIdParam, "params"),
  validateRequest(validateAssign),
  assignToMe
);
router.post(
  "/:id/comments",
  validateRequest(validateObjectIdParam, "params"),
  validateRequest(validateComment),
  addComment
);

export default router;
