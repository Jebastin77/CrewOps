import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import Button from "../common/Button.jsx";
import ErrorMessage from "../common/ErrorMessage.jsx";
import PasswordInput from "../common/PasswordInput.jsx";

// Shared by login and registration. Credentials always go through the real API;
// the frontend never holds, embeds or auto-fills any password.
export default function AuthForm({ mode }) {
  const isRegister = mode === "register";
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ name: "", email: "", password: "", confirmPassword: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const update = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));

  const finish = () => navigate(location.state?.from || "/", { replace: true });

  const submit = async (credentials) => {
    setError(null);
    setSubmitting(true);
    try {
      if (isRegister) {
        await register(credentials);
      } else {
        await login(credentials.email, credentials.password);
      }
      finish();
    } catch (err) {
      const fieldMessages = (err.details || []).map((d) => d.message);
      setError(fieldMessages.length ? fieldMessages.join(" ") : err.userMessage || "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setError(null);
    if (isRegister && form.name.trim().length < 2) {
      setError("Name must contain at least 2 characters");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError("Enter a valid email address");
      return;
    }
    if (form.password.length < 8) {
      setError("Password must contain at least 8 characters");
      return;
    }
    if (isRegister && (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password))) {
      setError("Password must include at least one letter and one number");
      return;
    }
    if (isRegister) {
      if (form.password !== form.confirmPassword) {
        setError("Passwords do not match");
        return;
      }
      submit({ name: form.name.trim(), email: form.email.trim(), password: form.password });
    } else {
      submit({ email: form.email.trim(), password: form.password });
    }
  };

  return (
    <form className="auth-form" onSubmit={handleSubmit} noValidate>
      {isRegister && (
        <label>
          <span>Name</span>
          <input type="text" autoComplete="name" value={form.name} onChange={update("name")} required maxLength={100} />
        </label>
      )}
      <label>
        <span>Email</span>
        <input type="email" autoComplete="email" value={form.email} onChange={update("email")} required />
      </label>
      <PasswordInput
        id={isRegister ? "register-password" : "login-password"}
        label="Password"
        autoComplete={isRegister ? "new-password" : "current-password"}
        value={form.password}
        onChange={update("password")}
        required
        minLength={8}
      />
      {isRegister && (
        <>
          <p className="muted small">At least 8 characters, including a letter and a number.</p>
          <PasswordInput
            id="register-confirm-password"
            label="Confirm password"
            autoComplete="new-password"
            value={form.confirmPassword}
            onChange={update("confirmPassword")}
            required
            minLength={8}
          />
        </>
      )}

      <ErrorMessage message={error} />

      <Button type="submit" loading={submitting}>
        {isRegister ? "Create account" : "Log in"}
      </Button>

      <p className="muted small auth-switch">
        {isRegister ? (
          <>Already have an account? <Link to="/login">Log in</Link></>
        ) : (
          <>New to CrewOps? <Link to="/register">Create an account</Link></>
        )}
      </p>
    </form>
  );
}
