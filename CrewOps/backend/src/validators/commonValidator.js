// Shared validation primitives used by the domain validators.
export const OBJECT_ID_PATTERN = /^[a-fA-F0-9]{24}$/;

export const isValidObjectId = (value) => typeof value === "string" && OBJECT_ID_PATTERN.test(value);

export const isNonEmptyString = (value, { max = 255 } = {}) =>
  typeof value === "string" && value.trim().length > 0 && value.trim().length <= max;

export const addError = (errors, field, message) => {
  errors.push({ field, message });
};
