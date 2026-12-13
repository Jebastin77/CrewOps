import { Outlet } from "react-router-dom";
import DashboardLayout from "../components/layout/DashboardLayout.jsx";

export default function MainLayout() {
  return (
    <DashboardLayout>
      <Outlet />
    </DashboardLayout>
  );
}
