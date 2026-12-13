import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import Button from "../common/Button.jsx";

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const title =
    location.pathname === "/" ? "Operations dashboard" :
    location.pathname === "/incidents" ? "Incidents" :
    location.pathname.startsWith("/incidents/") ? "Incident details" :
    location.pathname === "/alerts/simulator" ? "Alert simulator" :
    location.pathname === "/integrations" ? "Monitoring Integrations" : "CrewOps";

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <header className="navbar">
      <h1 className="navbar-title">{title}</h1>
      <div className="navbar-user">
        <span className="muted">{user?.name}</span>
        <Button variant="ghost" onClick={handleLogout}>Log out</Button>
      </div>
    </header>
  );
}
