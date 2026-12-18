import SolopsAiLauncher from '../components/SolopsAi/Launcher';
import { PwaBackButton } from "../components/PwaExperience";
import CalendarShortcut from "../components/CalendarShortcut";
import ReminderInbox from "../components/ReminderInbox";
import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

import {
  AppBar,
  Toolbar,
  Typography,
  Box,
  IconButton,
  Avatar,
  Breadcrumbs,
  Link,
  Tooltip,
} from "@mui/material";

import MenuIcon from "@mui/icons-material/Menu";
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight";
import FullscreenIcon from "@mui/icons-material/Fullscreen";
import FullscreenExitIcon from "@mui/icons-material/FullscreenExit";
import AccountCircleOutlinedIcon from "@mui/icons-material/AccountCircleOutlined";

const getEngineerPageMetadata = (pathname) => {
  if (pathname === "/sessions") return {title:"Login & Sessions",breadcrumb:"Login & Sessions"};
  if (pathname.includes("/calendar")) return {title:"Calendar",breadcrumb:"Calendar"};
  if (pathname.includes('/engineer/subsidies')) return { title:'Subsidy Tracker',breadcrumb:'Subsidy Tracker' };
  if (pathname.includes("/engineer/tasks")) return { title: "My Tasks & Blockers", breadcrumb: "Tasks" };
  if (pathname.includes("/engineer/service")) return { title: "Service & AMC", breadcrumb: "Service" };
  if (pathname.includes("/engineer/surveys"))
    return { title: "Site Surveys & Feasibility", breadcrumb: "Site Surveys" };
  if (pathname.includes("/engineer/projects"))
    return { title: "Assigned Projects & Installations", breadcrumb: "Projects" };
  if (pathname.includes("/engineer/calculator"))
    return { title: "Solar Feasibility Calculator", breadcrumb: "Calculator" };
  if (pathname.includes("/engineer/profile"))
    return { title: "Engineer Profile", breadcrumb: "Profile" };
  return { title: "Site Engineer Dashboard", breadcrumb: "Dashboard" };
};

export default function EngineerNavbar({
  handleDrawerToggle,
  handleToggleCollapse,
  collapsed,
  sidebarWidth = 260,
  navbarHeight = 64,
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isFullscreen, setIsFullscreen] = useState(false);

  const { title, breadcrumb } = getEngineerPageMetadata(location.pathname);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
        setIsFullscreen(false);
      }
    }
  };

  return (
    <AppBar
        className="crm-navbar"
      position="fixed"
      elevation={0}
      sx={{
        width: { xs: "100%", md: `calc(100% - ${sidebarWidth}px)` },
        ml: { xs:0, md: `${sidebarWidth}px` },
        backgroundColor: "#FFFFFF",
        borderBottom: "1px solid #E2E8F0",
        color: "#1E293B",
        height: `${navbarHeight}px`,
        justifyContent: "center",
        boxShadow: "0 1px 3px 0 rgba(15, 23, 42, 0.03)",
        zIndex: (theme) => theme.zIndex.drawer - 1,
        transition: "width 0.25s cubic-bezier(0.4, 0, 0.2, 1), margin-left 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
      }}
    >
      <Toolbar sx={{ justifyContent: "space-between", gap: 1, px: { xs: 2, sm: 3 } }}>
        {/* LEFT SECTION: Hamburger Toggle, Breadcrumbs & Page Title */}
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flex: 1, minWidth: 0 }}>
          <Tooltip title={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}>
            <IconButton
              color="inherit"
              edge="start"
              onClick={() => {
                if (window.innerWidth < 900) {
                  handleDrawerToggle?.();
                } else {
                  handleToggleCollapse?.();
                }
              }}
              sx={{ color: "#0F172A", p: 1 }}
            >
              <MenuIcon />
            </IconButton>
          </Tooltip>
            <PwaBackButton />

        {/* PAGE TITLE & BREADCRUMBS */}
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          <Breadcrumbs
            separator={<KeyboardArrowRightIcon sx={{ fontSize: "0.85rem", color: "#94A3B8" }} />}
            sx={{ display: { xs: "none", sm: "flex" }, fontSize: "0.75rem", mb: 0.2 }}
          >
            <Link
              underline="hover"
              color="#64748B"
              onClick={() => navigate("/engineer/dashboard")}
              sx={{ cursor: "pointer", fontWeight: 600 }}
            >
              Engineer Portal
            </Link>
            <Typography sx={{ fontSize: "0.75rem", fontWeight: 700, color: "#0F172A" }}>
              {breadcrumb}
            </Typography>
          </Breadcrumbs>
          <Typography noWrap title={title} sx={{ fontSize: {xs:"0.9rem",sm:"1.05rem"}, fontWeight: 800, color: "#0F172A", lineHeight: 1.2 }}>
            {title}
          </Typography>
        </Box>
        </Box>

        {/* RIGHT ACTIONS */}
        <GlobalSearch />
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexShrink: 0 }}>
          <CalendarShortcut /><SolopsAiLauncher /><ReminderInbox />
            <Tooltip title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}>
            <IconButton onClick={toggleFullscreen} sx={{ display:{xs:"none",sm:document.documentElement.requestFullscreen?"inline-flex":"none"}, color: "#64748B" }}>
              {isFullscreen ? <FullscreenExitIcon /> : <FullscreenIcon />}
            </IconButton>
          </Tooltip>

          <Tooltip title="View Profile">
            <IconButton onClick={() => navigate("/engineer/profile")} sx={{ p: 0.5 }}>
              <Avatar
                sx={{
                  width: 34,
                  height: 34,
                  bgcolor: "#0284C7",
                  fontSize: "0.85rem",
                  fontWeight: 700,
                  color: "#FFFFFF",
                }}
              >
                {(user?.full_name || user?.name || "E").charAt(0).toUpperCase()}
              </Avatar>
            </IconButton>
          </Tooltip>
        </Box>
      </Toolbar>
    </AppBar>
  );
}
import GlobalSearch from '../components/GlobalSearch';
