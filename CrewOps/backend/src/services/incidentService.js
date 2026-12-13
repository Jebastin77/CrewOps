import Incident from "../models/incidentModel.js";
import User from "../models/userModel.js";
import { ApiError } from "../utils/ApiError.js";
import {
  ACTIVE_STATUSES,
  INCIDENT_STATUS,
  TIMELINE_EVENT,
} from "../utils/constants.js";

// Allowed status transitions. RESOLVED is terminal.
const ALLOWED_TRANSITIONS = Object.freeze({
  [INCIDENT_STATUS.OPEN]: [INCIDENT_STATUS.INVESTIGATING, INCIDENT_STATUS.RESOLVED],
  [INCIDENT_STATUS.INVESTIGATING]: [INCIDENT_STATUS.RESOLVED],
  [INCIDENT_STATUS.RESOLVED]: [],
});

export const canTransition = (fromStatus, toStatus) =>
  (ALLOWED_TRANSITIONS[fromStatus] || []).includes(toStatus);

const INCIDENT_POPULATE = [
  { path: "assignee", select: "name email" },
  { path: "timeline.actor", select: "name email" },
];

export const getIncidentById = async (incidentId) => {
  const incident = await Incident.findById(incidentId).populate(INCIDENT_POPULATE);
  if (!incident) throw new ApiError(404, "Incident not found");
  return incident;
};

const requireIncident = async (incidentId) => {
  const incident = await Incident.findById(incidentId).select("status");
  if (!incident) throw new ApiError(404, "Incident not found");
  return incident;
};

// Status changes use a conditional update (the filter contains the expected
// current status). Concurrent transitions cannot both succeed, and a lost race
// returns 409 instead of silently overwriting.
export const transitionIncidentStatus = async (incidentId, targetStatus, actorId, now = new Date()) => {
  const current = await requireIncident(incidentId);

  if (current.status === targetStatus) {
    throw new ApiError(400, `Incident is already ${targetStatus}`);
  }
  if (!canTransition(current.status, targetStatus)) {
    throw new ApiError(400, `Invalid status transition from ${current.status} to ${targetStatus}`);
  }

  let filter;
  let update;
  if (targetStatus === INCIDENT_STATUS.INVESTIGATING) {
    filter = { _id: incidentId, status: INCIDENT_STATUS.OPEN };
    update = {
      $set: { status: INCIDENT_STATUS.INVESTIGATING, acknowledgedAt: now },
      $push: {
        timeline: {
          type: TIMELINE_EVENT.ACKNOWLEDGED,
          message: "Incident acknowledged and under investigation",
          actor: actorId,
          createdAt: now,
        },
      },
    };
  } else {
    // RESOLVED: remove activeFingerprint so a future alert can open a new incident.
    filter = { _id: incidentId, status: { $in: ACTIVE_STATUSES } };
    update = {
      $set: { status: INCIDENT_STATUS.RESOLVED, resolvedAt: now },
      $unset: { activeFingerprint: 1 },
      $push: {
        timeline: {
          type: TIMELINE_EVENT.RESOLVED,
          message: "Incident resolved",
          actor: actorId,
          createdAt: now,
        },
      },
    };
  }

  const updated = await Incident.findOneAndUpdate(filter, update, { returnDocument: "after" });
  if (!updated) {
    throw new ApiError(409, "Incident status changed concurrently. Refresh and try again.");
  }
  return getIncidentById(incidentId);
};

// Assigns the incident to the authenticated responder. The assignee is always
// derived from the authenticated user, never from the request body.
export const assignIncident = async (incidentId, actorId, now = new Date()) => {
  const responder = await User.findById(actorId).select("name");
  if (!responder) throw new ApiError(404, "Responder not found");

  const current = await requireIncident(incidentId);
  if (current.status === INCIDENT_STATUS.RESOLVED) {
    throw new ApiError(400, "Resolved incidents cannot be assigned");
  }

  const updated = await Incident.findOneAndUpdate(
    { _id: incidentId, status: { $in: ACTIVE_STATUSES } },
    {
      $set: { assignee: responder._id },
      $push: {
        timeline: {
          type: TIMELINE_EVENT.ASSIGNED,
          message: `Assigned to ${responder.name}`,
          actor: responder._id,
          createdAt: now,
        },
      },
    },
    { returnDocument: "after" }
  );
  if (!updated) {
    throw new ApiError(409, "Incident was resolved concurrently and cannot be assigned");
  }
  return getIncidentById(incidentId);
};

// Comments are timeline events, so they keep the chronological audit trail.
export const addIncidentComment = async (incidentId, content, actorId, now = new Date()) => {
  await requireIncident(incidentId);
  await Incident.updateOne(
    { _id: incidentId },
    {
      $push: {
        timeline: {
          type: TIMELINE_EVENT.COMMENT_ADDED,
          message: content.trim(),
          actor: actorId,
          createdAt: now,
        },
      },
    }
  );
  return getIncidentById(incidentId);
};
