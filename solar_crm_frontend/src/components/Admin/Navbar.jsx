import SolopsAiLauncher from '../SolopsAi/Launcher';
import { PwaBackButton } from "../PwaExperience";
import CalendarShortcut from "../CalendarShortcut";
import {portalRole} from "../../utils/portalRoles";
import useWorkspaceNavigate from "../../hooks/useWorkspaceNavigate";
import ReminderInbox from "../ReminderInbox";
import { useState, useEffect, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext"; // Agar aap useAuth Context use kar rahe hain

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
import MailOutlineIcon from "@mui/icons-material/EmailOutlined";

const API_BASE_URL =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_BASE_URL) ||
  (typeof window !== "undefined" && window.location.hostname !== "localhost" ? "" : "http://localhost:5000");

// Dynamic Breadcrumbs and Page Title Mapping
const getPageMetadata = (pathname) => {
  if (pathname.includes("/announcements")) return {title:"Announcement",breadcrumb:"Announcement"};
  if (pathname.includes("/ai-chatbot")) return {title:"SolOps AI",breadcrumb:"SolOps AI"};
  if (pathname === "/sessions") return {title:"Login & Sessions",breadcrumb:"Login & Sessions"};
  if (pathname.includes("/calendar")) return {title:"Calendar",breadcrumb:"Calendar"};
  if (pathname.startsWith("/team")) return { title: "Sales Team", breadcrumb: "Team" };
  if (pathname.startsWith("/followups")) return { title: "Team Follow-ups", breadcrumb: "Follow-ups" };
  if (pathname.startsWith("/stock")) return { title: "Stock Management", breadcrumb: "Stock" };
  if (pathname.startsWith("/quotations")) return { title: "Quotations", breadcrumb: "Quotations" };
  if (pathname.startsWith("/calculator")) return { title: "Solar Calculator", breadcrumb: "Solar Calculator" };
  if (pathname.startsWith("/invoices")) return { title: "Invoices & Billing", breadcrumb: "Invoices" };
  if (pathname.startsWith("/customers")) return { title: pathname === "/customers" ? "Customers" : "Customer Profile", breadcrumb: "Customers" };
  if (pathname.startsWith("/subsidies") || pathname === "/loans") return { title: "Subsidy & Finance", breadcrumb: "Subsidy & Finance" };
  if (pathname.startsWith("/projects")) return { title: "Projects", breadcrumb: "Projects" };
  if (pathname.startsWith("/users")) return { title: "User Management", breadcrumb: "Users" };
  if (pathname.startsWith("/leads")) return { title: "Lead Management", breadcrumb: "Leads" };
  if (pathname.startsWith("/login-sessions")) return { title: "Login & Sessions", breadcrumb: "Login & Sessions" };
  if (pathname.startsWith("/audit")) return { title: "Audit activity", breadcrumb: "Audit activity" };
  if (pathname.startsWith("/reports")) return { title: "Reports & Analytics", breadcrumb: "Reports" };
  if (pathname.startsWith("/settings")) return { title: "System Settings", breadcrumb: "Settings" };
  if (pathname.startsWith("/profile")) return { title: "My Profile", breadcrumb: "Profile" };
  return { title: "Dashboard Overview", breadcrumb: "Dashboard" };
};

const Navbar = ({ handleDrawerToggle, handleToggleCollapse, collapsed, sidebarWidth = 260, navbarHeight = 64 }) => {
  const location = useLocation();
  const navigate = useWorkspaceNavigate();

  // Try using AuthContext if available, otherwise fallback to state/localStorage
  let authUser = null;
  try {
    const auth = useAuth();
    authUser = auth?.user;
  } catch {
    // AuthProvider missing fallback
  }

  // Component States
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

  // Local Storage Fallback if Auth Context is not used
  const [localUser, setLocalUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "null");
    } catch {
      return null;
    }
  });

  const user = authUser || localUser;

  // Sync LocalStorage only if AuthContext isn't available
  useEffect(() => {
    if (authUser) return;

    const handleStorageChange = () => {
      try {
        const updated = JSON.parse(localStorage.getItem("user") || "null");
        setLocalUser(updated);
      } catch (e) {
        console.error("Error reading updated user state", e);
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, [authUser]);



  const fullName = user?.full_name || user?.name || "User";
  const roleName = user?.role_name || user?.role || "Administrator";

  // Stable Avatar URL Generator (No Date.now() to prevent blinking on clock update)
  const avatarSrc = useMemo(() => {
    const imgPath = user?.profile_image;
    if (!imgPath || imgPath === "null" || imgPath === "undefined" || imgPath.trim() === "") {
      return null;
    }

    if (imgPath.startsWith("http")) {
      return imgPath;
    }

    let cleanPath = imgPath.startsWith("/") ? imgPath.slice(1) : imgPath;

    if (!cleanPath.startsWith("uploads/profiles/")) {
      if (cleanPath.startsWith("uploads/")) {
        cleanPath = cleanPath.replace("uploads/", "uploads/profiles/");
      } else {
        cleanPath = `uploads/profiles/${cleanPath}`;
      }
    }

    return `${API_BASE_URL}/${cleanPath}`;
  }, [user?.profile_image]);

  // Dynamic Avatar Initials Generator
  const initials = fullName
    ? fullName
      .split(" ")
      .map((word) => word[0])
      .join("")
      .substring(0, 2)
      .toUpperCase()
    : "U";

  const pageMeta = /\/(finance|applications)\/dashboard$/.test(location.pathname) ? {title:portalRole(user)==='finance'?'Finance Dashboard':'Application Manager Dashboard',breadcrumb:'Dashboard'} : getPageMetadata(location.pathname.replace(/^\/(manager|finance|applications)(?=\/)/, ""));

  // Formatting Date and Time


  // Handle Profile Navigation Confirmation
  const handleOpenProfileConfirm = () => {
    setProfileDialogOpen(false);
    navigate("/profile");
  };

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
        <Toolbar sx={{ justifyContent: "space-between", gap: 1, px: { xs: 1.5, sm: 2 } }}>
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
                  bgcolor: "#F8FAFC",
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
                separator={"\u203a"}
                sx={{
                  fontSize: "0.75rem",
                  color: "#64748B",
                  mb: 0.2,
                  "& .MuiBreadcrumbs-separator": { color: "#94A3B8" },
                }}
              >
                <Link underline="hover" color="inherit" href={Number(user?.role_id)===2 ? "/manager/dashboard" : "/dashboard"}>
                  Dashboard
                </Link>
                <Typography sx={{ fontSize: "0.75rem", color: "#D97706", fontWeight: 600 }}>
                  {pageMeta.breadcrumb}
                </Typography>
              </Breadcrumbs>
              <Typography
                variant="h6"
                noWrap
                title={pageMeta.title}
                sx={{
                  fontWeight: 700,
                  fontSize: { xs: "1rem", sm: "1.1rem" },
                  color: "#0F172A",
                  lineHeight: 1.1,
                }}
              >
                {pageMeta.title}
              </Typography>
            </Box>
          </Box>

          <GlobalSearch />

          {/* RIGHT SECTION: Interactive Profile Area + Fullscreen */}
          <Box sx={{ display: "flex", alignItems: "center", gap: { xs: 0, sm: 1 }, flexShrink: 0 }}>
            {[1, 2].includes(Number(user?.role_id)) && !portalRole(user) && (
              <Tooltip title="Announcement">
                <IconButton aria-label="Open Announcement" onClick={() => navigate('/announcements')}
                  sx={{ width: 38, height: 38, flexShrink: 0, border: '1px solid #E2E8F0', borderRadius: 2, color: '#64748B', '&:hover': { bgcolor: '#FFF7ED', color: '#C2410C', borderColor: '#FED7AA' } }}>
                  <MailOutlineIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            <Box sx={{ display: { xs: 'none', sm: 'flex' } }}><CalendarShortcut /></Box><SolopsAiLauncher /><ReminderInbox />
            <Tooltip title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}>
              <IconButton
                onClick={toggleFullscreen}
                sx={{
                  display: { xs: 'none', sm: document.documentElement.requestFullscreen ? 'inline-flex' : 'none' },
                  color: "#475569",
                  backgroundColor: "#F8FAFC",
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
                gap: 1.2,
                cursor: "pointer",
                p: 0.8,
                borderRadius: "10px",
                backgroundColor: "transparent",
                "&:hover": {
                  backgroundColor: "#F8FAFC",
                  boxShadow: "0 1px 2px 0 rgba(0, 0, 0, 0.03)",
                },
                transition: "all 0.2s ease-in-out",
              }}
            >
              <Avatar
                key={user?.id || user?.email || "avatar-user"}
                src={avatarSrc || undefined}
                slotProps={{
                  img: {
                    onError: (e) => {
                      e.target.style.display = "none";
                    },
                  },
                }}
                sx={{
                  width: 38,
                  height: 38,
                  backgroundColor: "#005BAC",
                  fontSize: "0.875rem",
                  fontWeight: 700,
                  color: "#FFFFFF",
                }}
              >
                {initials}
              </Avatar>

              <Box sx={{ display: { xs: "none", lg: "block" }, maxWidth: 150 }}>
                <Typography
                  variant="subtitle2"
                  noWrap sx={{ fontWeight: 600, fontSize: "0.875rem", lineHeight: 1.2, color: "#0F172A" }}
                >
                  {fullName}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{ color: "#0284C7", fontSize: "0.72rem", fontWeight: 600, display: "block" }}
                >
                  {roleName}
                </Typography>
              </Box>

              <KeyboardArrowRightIcon className="crm-profile-chevron" sx={{ color: "#64748B", fontSize: 20 }} />
            </Box>
          </Box>
        </Toolbar>
      </AppBar>

      {/* Confirmation Dialog */}
      <Dialog
        open={profileDialogOpen}
        onClose={() => setProfileDialogOpen(false)}
        PaperProps={{ sx: { borderRadius: "14px", p: 1, width: '100%', maxWidth: 400, minWidth: 0, m: 2 } }}
      >
        <DialogTitle
          sx={{
            fontWeight: 700,
            color: "#0B3A63",
            pb: 1,
            display: "flex",
            alignItems: "center",
            gap: 1.2,
            fontSize: "1.1rem",
          }}
        >
          <AccountCircleOutlinedIcon sx={{ color: "#005BAC", fontSize: "1.5rem" }} />
          Open Profile
        </DialogTitle>

        <DialogContent>
          <DialogContentText sx={{ fontSize: "0.9rem", color: "#64748B" }}>
            Do you want to view and manage your profile?
          </DialogContentText>
        </DialogContent>

        <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
          <Button
            onClick={() => setProfileDialogOpen(false)}
            sx={{ color: "#64748B", fontWeight: 600, textTransform: "none" }}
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
              borderRadius: "8px",
              px: 2.5,
            }}
          >
            Open Profile
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default Navbar;
import GlobalSearch from '../GlobalSearch';
