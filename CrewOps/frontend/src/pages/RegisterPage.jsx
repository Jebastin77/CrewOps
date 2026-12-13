import { Navigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth.js";
import AuthForm from "../components/auth/AuthForm.jsx";

export default function RegisterPage() {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) return <Navigate to="/" replace />;
  return (
    <main className="auth-page">
      <section className="auth-card">
        <h1>Create your account</h1>
        <p className="muted">Join the responder roster for incident coordination.</p>
        <AuthForm mode="register" />
      </section>
    </main>
  );
}
