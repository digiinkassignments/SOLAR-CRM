import React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import usePlanFeatures from "../hooks/usePlanFeatures";

// Feature key mapping — kaunsa route kaunse plan feature se lock hai
const routeFeatureMap = {
  "/reports":          "has_reports",
  "/manager/reports":  "has_reports",
};

import {portalRole,homePath} from "../utils/portalRoles";

const PrivateRoute = ({ allowedRoles = [] }) => {
  const { user, token, loading } = useAuth();
  const location = useLocation();
  const { can, loading: planLoading } = usePlanFeatures();

  // 1. Context re-hydration wait
  if (loading) return null;

  // 2. Unauthenticated → Login
  if (!token || !user) return <Navigate to="/" state={{returnTo:location.pathname==='/sessions'?'/sessions':undefined}} replace />;

  // 3. Open access routes
  if (!allowedRoles || allowedRoles.length === 0) return <Outlet />;

  // 4. Role check
  const userRole = (user?.role_name || user?.role || "").toLowerCase().trim();
  const roleId = Number(user?.role_id) || 0;
  const portal=portalRole(user);
  if(portal && Number(user.is_password_changed)===0)return <Navigate to="/change-password" replace/>;
  if(portal && !allowedRoles.some(role=>role.toLowerCase()===userRole)) {
    // Shared/older project links must retain the project destination in this portal.
    const destination = portal === 'application-manager' && /^\/projects(?:\/|$)/.test(location.pathname)
      ? `/applications${location.pathname}${location.search}${location.hash}` : homePath(user);
    return <Navigate to={destination} replace/>;
  }
  const isCustomRole = !portal && (roleId > 4 || user?.is_system === 0) && allowedRoles.includes("Admin");

  // Custom roles use AdminLayout (sidebar filters dynamically by permissions)
  // so if allowedRoles includes "Admin" or "Super Admin", custom roles are allowed.
  const isAllowed = isCustomRole || allowedRoles.some((role) => {
    const target = role.toLowerCase().trim();
    return userRole.includes(target) || target.includes(userRole);
  });

  if (!isAllowed) {
    if (userRole.includes("manager"))  return <Navigate to="/manager/dashboard" replace />;
    if (userRole.includes("sales"))    return <Navigate to="/sales/dashboard" replace />;
    if (userRole.includes("engineer")) return <Navigate to="/engineer/dashboard" replace />;
    return <Navigate to="/login" replace />;
  }

  // 5. Plan feature check — URL se bhi lock
  const currentPath = window.location.pathname;
  const requiredFeature = routeFeatureMap[currentPath];
  if (requiredFeature && planLoading) return null;
  if (requiredFeature && !can(requiredFeature)) {
    // Role ke hisaab se dashboard pe bhejo
    if (userRole.includes("manager"))  return <Navigate to="/manager/dashboard" replace />;
    if (userRole.includes("sales"))    return <Navigate to="/sales/dashboard" replace />;
    if (userRole.includes("engineer")) return <Navigate to="/engineer/dashboard" replace />;
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
};

export default PrivateRoute;