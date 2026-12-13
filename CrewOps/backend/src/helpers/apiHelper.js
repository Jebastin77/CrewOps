// Reusable query-string processing: pagination, sorting, filtering and search.
// Only whitelisted fields are ever used in MongoDB queries.

export const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const toPositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

export const parsePagination = (query = {}, { defaultLimit = 10, maxLimit = 50 } = {}) => {
  const page = toPositiveInt(query.page, 1);
  const limit = Math.min(toPositiveInt(query.limit, defaultLimit), maxLimit);
  return { page, limit, skip: (page - 1) * limit };
};

export const buildPaginationMeta = ({ page, limit, total }) => ({
  page,
  limit,
  total,
  totalPages: Math.max(1, Math.ceil(total / limit)),
});

// fieldConfig: { exact: [...], lowercase: [...], search: "field" }
export const buildFilter = (query = {}, fieldConfig = {}) => {
  const filter = {};
  for (const field of fieldConfig.exact || []) {
    if (typeof query[field] === "string" && query[field].trim()) {
      filter[field] = query[field].trim();
    }
  }
  for (const field of fieldConfig.lowercase || []) {
    if (typeof query[field] === "string" && query[field].trim()) {
      filter[field] = query[field].trim().toLowerCase();
    }
  }
  if (fieldConfig.search && typeof query.search === "string" && query.search.trim()) {
    filter[fieldConfig.search] = {
      $regex: escapeRegex(query.search.trim()),
      $options: "i",
    };
  }
  return filter;
};

// allowedSortFields: { lastSeenAt: true }; returns a Mongoose sort object.
export const buildSort = (query = {}, allowedSortFields = {}, defaultSort = { lastSeenAt: -1 }) => {
  if (typeof query.sortBy !== "string" || !allowedSortFields[query.sortBy]) {
    return defaultSort;
  }
  const direction = query.sortOrder === "asc" ? 1 : -1;
  return { [query.sortBy]: direction };
};
