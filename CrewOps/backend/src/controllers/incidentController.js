import Incident from "../models/incidentModel.js";
import { asyncHandler } from "../helpers/asyncHandler.js";
import { sendResponse } from "../helpers/responseHelper.js";
import {
  buildFilter,
  buildPaginationMeta,
  buildSort,
  parsePagination,
} from "../helpers/apiHelper.js";
import {
  assignIncident,
  addIncidentComment,
  getIncidentById,
  transitionIncidentStatus,
} from "../services/incidentService.js";

const LIST_SORT_FIELDS = { lastSeenAt: true };

// GET /api/incidents
export const listIncidents = asyncHandler(async (req, res) => {
  const filter = buildFilter(req.query, {
    exact: ["status", "severity"],
    lowercase: ["service", "environment"],
    search: "title",
  });
  const sort = buildSort(req.query, LIST_SORT_FIELDS);
  const { page, limit, skip } = parsePagination(req.query);

  const [incidents, total] = await Promise.all([
    Incident.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .select("-timeline")
      .populate({ path: "assignee", select: "name email" }),
    Incident.countDocuments(filter),
  ]);

  return sendResponse(res, 200, "Incidents retrieved", {
    incidents: incidents.map((doc) => doc.toJSON()),
    pagination: buildPaginationMeta({ page, limit, total }),
  });
});

// GET /api/incidents/:id
export const getIncident = asyncHandler(async (req, res) => {
  const incident = await getIncidentById(req.params.id);
  return sendResponse(res, 200, "Incident retrieved", { incident: incident.toJSON() });
});

// PATCH /api/incidents/:id/status
export const updateIncidentStatus = asyncHandler(async (req, res) => {
  const incident = await transitionIncidentStatus(req.params.id, req.body.status, req.user.id);
  return sendResponse(res, 200, `Incident moved to ${incident.status}`, { incident: incident.toJSON() });
});

// PATCH /api/incidents/:id/assign
export const assignToMe = asyncHandler(async (req, res) => {
  const incident = await assignIncident(req.params.id, req.user.id);
  return sendResponse(res, 200, "Incident assigned", { incident: incident.toJSON() });
});

// POST /api/incidents/:id/comments
export const addComment = asyncHandler(async (req, res) => {
  const incident = await addIncidentComment(req.params.id, req.body.content, req.user.id);
  return sendResponse(res, 201, "Comment added", { incident: incident.toJSON() });
});
