import { ENVIRONMENT, INCIDENT_STATUS, SEVERITY } from "../utils/constants.js";
import { addError, isNonEmptyString, isValidObjectId } from "./commonValidator.js";

export const validateObjectIdParam = (params) => {
  const errors = [];
  if (!isValidObjectId(params.id)) {
    addError(errors, "id", "Invalid incident id");
  }
  return errors;
};

// Only INVESTIGATING (acknowledge) and RESOLVED can be requested manually.
export const validateStatusUpdate = (body) => {
  const errors = [];
  const allowed = [INCIDENT_STATUS.INVESTIGATING, INCIDENT_STATUS.RESOLVED];
  if (!allowed.includes(body.status)) {
    addError(errors, "status", "status must be INVESTIGATING or RESOLVED");
  }
  return errors;
};

// Assignment always targets the authenticated user. Clients may not choose
// another assignee, which blocks mass-assignment style manipulation.
export const validateAssign = (body) => {
  const errors = [];
  if (body && Object.prototype.hasOwnProperty.call(body, "assignee")) {
    addError(errors, "assignee", "Assignee is derived from the authenticated user and cannot be set");
  }
  return errors;
};

export const validateComment = (body) => {
  const errors = [];
  if (!isNonEmptyString(body.content, { max: 1000 })) {
    addError(errors, "content", "Comment content is required (max 1000 characters)");
  }
  return errors;
};

const isPositiveIntString = (value) => /^[1-9]\d{0,5}$/.test(value);

export const validateIncidentQuery = (query) => {
  const errors = [];
  const checkEnum = (field, allowed) => {
    if (query[field] !== undefined && !allowed.includes(String(query[field]).trim())) {
      addError(errors, field, `${field} must be one of: ${allowed.join(", ")}`);
    }
  };
  checkEnum("status", Object.values(INCIDENT_STATUS));
  checkEnum("severity", Object.values(SEVERITY));
  checkEnum("environment", Object.values(ENVIRONMENT));
  for (const field of ["service", "search"]) {
    if (query[field] !== undefined && (typeof query[field] !== "string" || query[field].length > 100)) {
      addError(errors, field, `${field} must be a string of at most 100 characters`);
    }
  }
  for (const field of ["page", "limit"]) {
    if (query[field] !== undefined && !isPositiveIntString(String(query[field]))) {
      addError(errors, field, `${field} must be a positive integer`);
    }
  }
  if (query.sortOrder !== undefined && !["asc", "desc"].includes(query.sortOrder)) {
    addError(errors, "sortOrder", "sortOrder must be asc or desc");
  }
  if (query.sortBy !== undefined && query.sortBy !== "lastSeenAt") {
    addError(errors, "sortBy", "sortBy must be lastSeenAt");
  }
  return errors;
};
