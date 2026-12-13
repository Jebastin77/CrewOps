import { Navigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth.js";
import AuthForm from "../components/auth/AuthForm.jsx";

export default function LoginPage() {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) return <Navigate to="/" replace />;
  return (
    <main className="auth-page">
      <section className="auth-card">
        <h1>Sign in to CrewOps</h1>
        <p className="muted">Coordinate incidents and track alert deduplication.</p>
        <AuthForm mode="login" />
      </section>
    </main>
  );
}
