import { useState } from "react";
import { NavLink } from "react-router-dom";

export default function Sidebar() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <button type="button" className="menu-toggle" aria-expanded={open} aria-controls="primary-sidebar" onClick={() => setOpen((current) => !current)}>
        <span aria-hidden="true">☰</span>
        <span>Menu</span>
      </button>
      {open && <button type="button" className="sidebar-backdrop" aria-label="Close navigation" onClick={close} />}
      <aside id="primary-sidebar" className={`sidebar ${open ? "sidebar-open" : ""}`} aria-label="Primary navigation">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">◆</span>
          <span>CrewOps</span>
          <button type="button" className="sidebar-close" aria-label="Close navigation" onClick={close}>×</button>
        </div>
        <nav>
          <NavLink to="/" end onClick={close} className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`}>
            <span aria-hidden="true">▦</span> Dashboard
          </NavLink>
          <NavLink to="/incidents" onClick={close} className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`}>
            <span aria-hidden="true">◉</span> Incidents
          </NavLink>
          <NavLink to="/alerts/simulator" onClick={close} className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`}>
            <span aria-hidden="true">⚡</span> Alert Simulator
          </NavLink>
          <NavLink to="/integrations" onClick={close} className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`}>
            <span aria-hidden="true">⌁</span> Monitoring Integrations
          </NavLink>
        </nav>
        <p className="sidebar-footer muted small">Development environment</p>
      </aside>
    </>
  );
}
