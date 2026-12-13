import { ApiError } from "../utils/ApiError.js";

// Runs a validator function against req.body, req.query or req.params.
// Validators return an array of { field, message } objects; empty means valid.
export const validateRequest = (validator, source = "body", onInvalid = null) => (req, res, next) => {
  const errors = validator(req[source] ?? {});
  if (errors.length > 0) {
    onInvalid?.(req, errors);
    return next(new ApiError(422, "Validation failed", errors));
  }
  next();
};
