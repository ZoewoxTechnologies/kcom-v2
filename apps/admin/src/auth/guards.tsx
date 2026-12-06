import { Spinner } from "@kcom/ui";
import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "./AuthProvider";
import { can } from "@kcom/permissions";
import type { Permission } from "@kcom/permissions";
import { ForbiddenPage } from "../pages/ForbiddenPage";

/** Sends visitors without a session to /sign-in, remembering where they were headed. */
export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === "loading")
    return (
      <div className="kc-admin-loading">
        <Spinner label="Loading" />
      </div>
    );
  if (status === "signed-out") {
    return <Navigate to="/sign-in" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

/** Sends signed-in users to the dashboard, for pages only signed-out visitors need. */
export function RequireSignedOut() {
  const { status } = useAuth();
  if (status === "loading")
    return (
      <div className="kc-admin-loading">
        <Spinner label="Loading" />
      </div>
    );
  if (status === "signed-in") return <Navigate to="/" replace />;
  return <Outlet />;
}

/** Shows the friendly 403 page unless the user's role grants the permission. */
export function RequirePermission({ permission }: { permission: Permission }) {
  const { user } = useAuth();
  if (!user || !can(user.role, permission)) return <ForbiddenPage />;
  return <Outlet />;
}
