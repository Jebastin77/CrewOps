import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles/global.css";
import "./styles/components.css";
import "./styles/dashboard.css";

document.documentElement.classList.remove("dark");
document.documentElement.removeAttribute("data-theme");
document.documentElement.style.colorScheme = "light";
window.localStorage.removeItem("crewops-theme");

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
