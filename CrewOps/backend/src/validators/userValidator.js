import { addError, isNonEmptyString } from "./commonValidator.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isValidEmail = (email) =>
  typeof email === "string" && email.length <= 254 && EMAIL_PATTERN.test(email.trim());

// Minimum 8, maximum 72 (bcrypt input limit), at least one letter and one digit.
export const isValidPassword = (password) =>
  typeof password === "string" &&
  password.length >= 8 &&
  password.length <= 72 &&
  /[A-Za-z]/.test(password) &&
  /\d/.test(password);

export const validateRegister = (body) => {
  const errors = [];
  if (!isNonEmptyString(body.name, { max: 100 })) {
    addError(errors, "name", "Name is required (max 100 characters)");
  }
  if (!isValidEmail(body.email)) {
    addError(errors, "email", "A valid email is required");
  }
  if (!isValidPassword(body.password)) {
    addError(
      errors,
      "password",
      "Password must be 8-72 characters and contain at least one letter and one number"
    );
  }
  return errors;
};

export const validateLogin = (body) => {
  const errors = [];
  if (!isValidEmail(body.email)) {
    addError(errors, "email", "A valid email is required");
  }
  if (typeof body.password !== "string" || body.password.length === 0) {
    addError(errors, "password", "Password is required");
  }
  return errors;
};
