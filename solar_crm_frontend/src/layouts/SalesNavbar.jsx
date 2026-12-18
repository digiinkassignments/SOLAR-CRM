import SolopsAiLauncher from '../components/SolopsAi/Launcher';
import { PwaBackButton } from "../components/PwaExperience";
import CalendarShortcut from "../components/CalendarShortcut";
import { uiColors } from '../theme/tokens';
import ReminderInbox from "../components/ReminderInbox";
import { useState, useEffect } from "react";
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
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Button,
  Tooltip,
} from "@mui/material";

// Material UI Icons
import MenuIcon from "@mui/icons-material/Menu";
import AccessTimeOutlinedIcon from "@mui/icons-material/AccessTimeOutlined";
import AccountCircleOutlinedIcon from "@mui/icons-material/AccountCircleOutlined";
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight";
import FullscreenIcon from "@mui/icons-material/Fullscreen";
import FullscreenExitIcon from "@mui/icons-material/FullscreenExit";

const API_BASE_URL =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_BASE_URL) ||
  (typeof window !== "undefined" ? window.location.origin : "");

// Sales Dynamic Breadcrumbs and Page Title Mapping
const getSalesPageMetadata = (pathname) => {
  if (pathname === "/sessions") return {title:"Login & Sessions",breadcrumb:"Login & Sessions"};
  if (pathname.includes("/calendar")) return {title:"Calendar",breadcrumb:"Calendar"};
  if (pathname.includes('/sales/subsidies')) return { title:'Subsidy Tracker',breadcrumb:'Subsidy Tracker' };
  if (pathname.includes("/sales/leads/today-followups")) return { title: "Today's Follow-up", breadcrumb: "Follow-ups" };
  if (pathname.includes("/sales/leads/birthdays")) return { title: "Birthdays / Events", breadcrumb: "Birthdays / Events" };
  if (pathname.includes("/sales/leads"))
    return { title: "My Solar Leads", breadcrumb: "My Leads" };
  if (pathname.includes("/sales/followups"))
    return { title: "Daily Call Follow-ups", breadcrumb: "Follow-ups" };
  if (pathname.includes("/sales/profile"))
    return { title: "Sales Executive Profile", breadcrumb: "Profile" };
  return { title: "Sales Dashboard Overview", breadcrumb: "Dashboard" };
};

const SalesNavbar = ({ handleDrawerToggle, handleToggleCollapse, collapsed, sidebarWidth = 260, navbarHeight = 64 }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [profileDialogOpen, setProfileDialogOpen] = useState(false);

  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFSChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFSChange);
    return () => document.removeEventListener("fullscreenchange", handleFSChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch((err) => console.error("Error enabling fullscreen:", err));
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  };



  const fullName = user?.full_name || user?.name || "Sales Executive";
  const roleName = user?.role_name || user?.role || "Salesperson";

  const getAvatarUrl = (imgPath) => {
    if (!imgPath || imgPath === "null" || imgPath === "undefined" || imgPath.trim() === "") return null;
    if (imgPath.startsWith("http")) return imgPath;

    let cleanPath = imgPath.startsWith("/") ? imgPath.slice(1) : imgPath;
    if (!cleanPath.startsWith("uploads/profiles/")) {
      if (cleanPath.startsWith("uploads/")) {
        cleanPath = cleanPath.replace("uploads/", "uploads/profiles/");
      } else {
        cleanPath = `uploads/profiles/${cleanPath}`;
      }
    }
    return `${API_BASE_URL}/${cleanPath}`;
  };

  const initials = fullName
    ? fullName
        .split(" ")
        .map((word) => word[0])
        .join("")
        .substring(0, 2)
        .toUpperCase()
    : "S";

  const pageMeta = getSalesPageMetadata(location.pathname);

  // Date Formatting


  const handleOpenProfileConfirm = () => {
    setProfileDialogOpen(false);
    navigate("/sales/profile");
  };

  const avatarSrc = getAvatarUrl(user?.profile_image);

  return (
    <>
      <AppBar
        className="crm-navbar"
        position="fixed"
        elevation={0}
        sx={{
          width: { md: `calc(100% - ${sidebarWidth}px)` },
          ml: { md: `${sidebarWidth}px` },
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
        <Toolbar sx={{ justifyContent: "space-between", px: { xs: 2, sm: 3 } }}>
          {/* LEFT SECTION: Hamburger (Mobile + Desktop Collapse), Breadcrumbs & Dynamic Title */}
          <Box sx={{ display: "flex", alignItems: "center", gap: { xs: .5, sm: 1.5 }, flex: { xs: 1, lg: "0 1 auto" }, minWidth: 0 }}>
            <Tooltip title={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}>
              <IconButton
                color="inherit"
                aria-label="toggle sidebar"
                edge="start"
                onClick={() => {
                  if (window.innerWidth < 900) {
                    handleDrawerToggle?.();
                  } else {
                    handleToggleCollapse?.();
                  }
                }}
                sx={{
                  color: "#0F172A",
                  bgcolor: uiColors.background,
                  border: "1px solid #E2E8F0",
                  borderRadius: "8px",
                  p: 0.8,
                  "&:hover": { bgcolor: "#F1F5F9" },
                }}
              >
                <MenuIcon sx={{ fontSize: 20 }} />
              </IconButton>
            </Tooltip>
            <PwaBackButton />

            <Box sx={{ minWidth: 0 }}>
              <Breadcrumbs
                separator="›"
                sx={{
                  fontSize: "0.72rem",
                  color: "#64748B",
                  mb: 0.1,
                  "& .MuiBreadcrumbs-separator": { color: "#94A3B8" },
                }}
              >
                <Link
                  underline="hover"
                  color="inherit"
                  sx={{ cursor: "pointer" }}
                  onClick={() => navigate("/sales/dashboard")}
                >
                  Sales Portal
                </Link>
                <Typography sx={{ fontSize: "0.72rem", color: "#D97706", fontWeight: 600 }}>
                  {pageMeta.breadcrumb}
                </Typography>
              </Breadcrumbs>
              <Typography
                variant="h6"
                noWrap
                title={pageMeta.title}
                sx={{
                  fontWeight: 700,
                  fontSize: { xs: "0.95rem", sm: "1.05rem" },
                  color: "#0F172A",
                  lineHeight: 1.1,
                }}
              >
                {pageMeta.title}
              </Typography>
            </Box>
          </Box>

          <GlobalSearch />

          {/* RIGHT SECTION: Profile Trigger + Fullscreen */}
          <Box sx={{ display: "flex", alignItems: "center", gap: { xs: 0, sm: 1 }, flexShrink: 0 }}>
            <CalendarShortcut /><SolopsAiLauncher /><ReminderInbox />
            <Tooltip title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}>
              <IconButton
                onClick={toggleFullscreen}
                sx={{
                  display: { xs: 'none', sm: document.documentElement.requestFullscreen ? 'inline-flex' : 'none' },
                  color: "#475569",
                  backgroundColor: uiColors.background,
                  border: "1px solid #E2E8F0",
                  borderRadius: "10px",
                  width: 38,
                  height: 38,
                  "&:hover": { backgroundColor: "#F1F5F9", color: "#0F172A" },
                  transition: "all 0.2s ease-in-out",
                }}
              >
                {isFullscreen ? <FullscreenExitIcon sx={{ fontSize: 20 }} /> : <FullscreenIcon sx={{ fontSize: 20 }} />}
              </IconButton>
            </Tooltip>

            <Box
              onClick={() => setProfileDialogOpen(true)}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                cursor: "pointer",
                p: 0.6,
                borderRadius: "8px",
                "&:hover": {
                  backgroundColor: uiColors.background,
                  boxShadow: "0 1px 2px 0 rgba(0, 0, 0, 0.03)",
                },
                transition: "all 0.2s ease-in-out",
              }}
            >
              <Avatar
                key={user?.id || initials}
                src={avatarSrc || undefined}
                slotProps={{
                  img: {
                    onError: (e) => {
                      e.target.style.display = "none";
                    },
                  },
                }}
                sx={{
                  width: 34,
                  height: 34,
                  backgroundColor: "#005BAC",
                  fontSize: "0.8rem",
                  fontWeight: 700,
                  color: "#FFFFFF",
                }}
              >
                {initials}
              </Avatar>

              <Box sx={{ display: { xs: "none", sm: "block" } }}>
                <Typography
                  variant="subtitle2"
                  sx={{ fontWeight: 600, fontSize: "0.82rem", lineHeight: 1.1, color: "#0F172A" }}
                >
                  {fullName}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{ color: "#0284C7", fontSize: "0.68rem", fontWeight: 600, display: "block" }}
                >
                  {roleName}
                </Typography>
              </Box>

              <KeyboardArrowRightIcon sx={{ color: "#64748B", fontSize: 18 }} />
            </Box>
          </Box>
        </Toolbar>
      </AppBar>

      {/* Profile Dialog Modal */}
      <Dialog
        open={profileDialogOpen}
        onClose={() => setProfileDialogOpen(false)}
        PaperProps={{ sx: { borderRadius: "12px", p: 0.5, minWidth: 320 } }}
      >
        <DialogTitle
          sx={{
            fontWeight: 700,
            color: "#0B3A63",
            pb: 1,
            display: "flex",
            alignItems: "center",
            gap: 1,
            fontSize: "1rem",
          }}
        >
          <AccountCircleOutlinedIcon sx={{ color: "#005BAC", fontSize: "1.3rem" }} />
          Open Sales Profile
        </DialogTitle>

        <DialogContent>
          <DialogContentText sx={{ fontSize: "0.85rem", color: "#64748B" }}>
            Do you want to view and manage your Sales Representative profile?
          </DialogContentText>
        </DialogContent>

        <DialogActions sx={{ px: 2, pb: 1.5, gap: 1 }}>
          <Button
            onClick={() => setProfileDialogOpen(false)}
            sx={{ color: "#64748B", fontWeight: 600, textTransform: "none", fontSize: "0.8rem" }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleOpenProfileConfirm}
            variant="contained"
            disableElevation
            sx={{
              backgroundColor: "#005BAC",
              "&:hover": { backgroundColor: "#0A6FD8" },
              fontWeight: 600,
              textTransform: "none",
              borderRadius: "6px",
              px: 2,
              fontSize: "0.8rem",
            }}
          >
            Open Profile
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default SalesNavbar;
import GlobalSearch from '../components/GlobalSearch';
