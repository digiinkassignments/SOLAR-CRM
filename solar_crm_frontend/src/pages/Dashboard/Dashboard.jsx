import DashboardCalendar from '../../components/DashboardCalendar';
import AdminCharts from '../../components/AdminCharts';
import CompanyEnquiryQR from '../../components/CompanyEnquiryQR';
import { uiColors } from '../../theme/tokens';
import useWorkspaceNavigate from "../../hooks/useWorkspaceNavigate";
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import api from "../../api/axios";
import { getAdminDashboardStats } from "../../services/dashboardService";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
  Legend,
  BarChart,
  Bar,
} from "recharts";

import {
  Box,
  Typography,
  Button,
  IconButton,
  Tooltip,
  Paper,
  Card,
  CardContent,
  Avatar,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Skeleton,
  Stack,
  Grow,
  Fade,
} from "@mui/material";

// Icons
import LogoutIcon from "@mui/icons-material/Logout";
import WbSunnyIcon from "@mui/icons-material/WbSunny";
import AttachMoneyIcon from "@mui/icons-material/AttachMoney";
import ShowChartIcon from "@mui/icons-material/ShowChart";
import PieChartOutlinedIcon from "@mui/icons-material/PieChartOutlined";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import ErrorOutlineOutlinedIcon from "@mui/icons-material/ErrorOutlineOutlined";
import HistoryIcon from "@mui/icons-material/History";
import SourceOutlinedIcon from "@mui/icons-material/SourceOutlined";
import TrendingUpOutlinedIcon from "@mui/icons-material/TrendingUpOutlined";
import AddCircleOutlineOutlinedIcon from "@mui/icons-material/AddCircleOutlineOutlined";
import PersonAddAltOutlinedIcon from "@mui/icons-material/PersonAddAltOutlined";
import SwapHorizOutlinedIcon from "@mui/icons-material/SwapHorizOutlined";
import SyncAltOutlinedIcon from "@mui/icons-material/SyncAltOutlined";
import EventAvailableOutlinedIcon from "@mui/icons-material/EventAvailableOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import FlagOutlinedIcon from "@mui/icons-material/FlagOutlined";
import EmojiEventsIcon from "@mui/icons-material/EmojiEvents";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import StarsIcon from "@mui/icons-material/Stars";
import LeaderboardIcon from "@mui/icons-material/Leaderboard";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import LanguageIcon from "@mui/icons-material/Language";
import WarningAmberOutlinedIcon from "@mui/icons-material/WarningAmberOutlined";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";

// ======================================================
// SOLAR BRAND DESIGN SYSTEM
// ======================================================
const COLORS = {
  primary: uiColors.primary,
  primaryDark: uiColors.primaryDark,
  primarySoft: uiColors.primarySoft,
  secondary: "#F59E0B",
  secondaryDark: "#D97706",
  secondarySoft: "#FEF3C7",
  bg: "#F8FAFC",
  card: "#FFFFFF",
  border: "#E2E8F0",
  success: "#16A34A",
  successSoft: "#DCFCE7",
  danger: "#DC2626",
  dangerSoft: "#FEE2E2",
  warning: "#D97706",
  warningSoft: "#FEF3C7",
  info: "#0284C7",
  infoSoft: "#E0F2FE",
  purple: "#7C3AED",
  purpleSoft: "#EDE9FE",
  textPrimary: "#111827",
  textSecondary: "#374151",
  textMuted: "#94A3B8",
};

const PIE_COLORS = ["#0284C7", "#D97706", "#7C3AED", "#9333EA", "#C026D3", "#16A34A", "#DC2626", "#64748B"];

const STATUS_STYLES = {
  "New Lead": { bg: "#F0F9FF", color: "#0284C7", border: "#BAE6FD", dot: "#0284C7" },
  Contacted: { bg: "#FFFBEB", color: "#D97706", border: "#FDE68A", dot: "#D97706" },
  "Follow-up Pending": { bg: "#FFFBEB", color: "#D97706", border: "#FDE68A", dot: "#D97706" },
  "Site Visit Scheduled": { bg: "#F5F3FF", color: "#7C3AED", border: "#DDD6FE", dot: "#7C3AED" },
  "Quotation Sent": { bg: "#EEF2FF", color: "#4F46E5", border: "#C7D2FE", dot: "#4F46E5" },
  Negotiation: { bg: "#FDF2F8", color: "#DB2777", border: "#FBCFE8", dot: "#DB2777" },
  Won: { bg: "#F0FDF4", color: "#16A34A", border: "#BBF7D0", dot: "#16A34A" },
  Lost: { bg: "#FEF2F2", color: "#DC2626", border: "#FECACA", dot: "#DC2626" },
  "Not Interested": { bg: "#F8FAFC", color: "#64748B", border: "#E2E8F0", dot: "#94A3B8" },
};

const ACTION_STYLE_MAP = {
  "Lead Created": { icon: AddCircleOutlineOutlinedIcon, color: COLORS.info, soft: COLORS.infoSoft },
  "Lead Assigned": { icon: PersonAddAltOutlinedIcon, color: COLORS.primary, soft: COLORS.primarySoft },
  "Lead Reassigned": { icon: SwapHorizOutlinedIcon, color: COLORS.primary, soft: COLORS.primarySoft },
  "Lead Updated": { icon: SyncAltOutlinedIcon, color: COLORS.textSecondary, soft: "#F1F5F9" },
  "Status Changed": { icon: SyncAltOutlinedIcon, color: COLORS.purple, soft: COLORS.purpleSoft },
  "Follow-up Added": { icon: EventAvailableOutlinedIcon, color: COLORS.info, soft: COLORS.infoSoft },
  "Quotation Sent": { icon: ReceiptLongOutlinedIcon, color: COLORS.success, soft: COLORS.successSoft },
  "Site Visit Scheduled": { icon: PlaceOutlinedIcon, color: COLORS.warning, soft: COLORS.warningSoft },
  "Lead Closed": { icon: FlagOutlinedIcon, color: COLORS.success, soft: COLORS.successSoft },
};

const getActionStyle = (actionType) =>
  ACTION_STYLE_MAP[actionType] || { icon: HistoryIcon, color: COLORS.textSecondary, soft: "#F1F5F9" };

// ======================================================
// HELPERS
// ======================================================
const formatCompactINR = (value) => {
  const n = Number(value) || 0;
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`;
  return `₹${n.toLocaleString("en-IN")}`;
};

const formatCapacity = (kw) => {
  const n = Number(kw) || 0;
  if (n >= 1000) return `${(n / 1000).toFixed(2)} MW`;
  return `${n.toFixed(1)} kW`;
};

const formatRelativeTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  const diffMins = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins} min ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours} hr ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? "s" : ""} ago`;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
};

const hashHue = (str = "") => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
  return Math.abs(hash) % 360;
};

const getInitials = (name) => {
  if (!name || typeof name !== "string") return "?";
  const parts = name.trim().split(" ");
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
};

const GradientAvatar = ({ name, size = 30 }) => {
  const hue = hashHue(name || "?");
  return (
    <Avatar
      sx={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        fontWeight: 700,
        background: `linear-gradient(135deg, hsl(${hue},58%,50%), hsl(${hue + 30},60%,42%))`,
      }}
    >
      {getInitials(name)}
    </Avatar>
  );
};

const getSourceBadge = (source) => {
  const s = (source || "Direct").toLowerCase();
  let icon = <LanguageIcon sx={{ fontSize: 13 }} />;
  let color = "#0284C7";
  let bg = "#F0F9FF";
  let border = "#BAE6FD";

  if (s.includes("referral") || s.includes("reference") || s.includes("word")) {
    icon = <PeopleAltOutlinedIcon sx={{ fontSize: 13 }} />;
    color = "#16A34A";
    bg = "#F0FDF4";
    border = "#BBF7D0";
  } else if (s.includes("call") || s.includes("phone")) {
    icon = <SourceOutlinedIcon sx={{ fontSize: 13 }} />;
    color = "#D97706";
    bg = "#FFFBEB";
    border = "#FDE68A";
  } else if (s.includes("facebook") || s.includes("social") || s.includes("insta")) {
    icon = <SourceOutlinedIcon sx={{ fontSize: 13 }} />;
    color = "#7C3AED";
    bg = "#F5F3FF";
    border = "#DDD6FE";
  } else if (!source) {
    icon = <SourceOutlinedIcon sx={{ fontSize: 13 }} />;
    color = "#64748B";
    bg = "#F8FAFC";
    border = "#E2E8F0";
  }

  return (
    <Box
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.6,
        px: 1,
        py: 0.3,
        borderRadius: "6px",
        bgcolor: bg,
        color: color,
        border: `1px solid ${border}`,
        fontSize: "0.7rem",
        fontWeight: 600,
      }}
    >
      {icon}
      <span>{source || "Direct"}</span>
    </Box>
  );
};

// ======================================================
// CLICKABLE KPI CARD COMPONENT
// ======================================================
const StatCard = ({ label, value, caption, icon, color, softColor, loading, onClick, index = 0 }) => (
  <Grow in timeout={300 + index * 100}>
    <Card
      elevation={0}
      onClick={onClick}
      sx={{
        minWidth: 0,
        height: "100%",
        borderRadius: "20px",
        border: `1px solid ${COLORS.border}`,
        backgroundColor: softColor || "#FFF7ED",
        cursor: onClick ? "pointer" : "default",
        transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
        "&:hover": onClick
          ? {
              boxShadow: "0 10px 24px rgba(15,23,42,0.08)",
              transform: "translateY(-3px)",
              borderColor: color,
            }
          : {},
      }}
    >
      <CardContent sx={{ p: { xs: 1.75, sm: 2.25 }, height: "100%", boxSizing: "border-box" }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", mb: 1.2 }}>
          <Typography sx={{ color: "#111827", fontWeight: 800, fontSize: "0.68rem", letterSpacing: "0.04em" }}>
            {label}
          </Typography>
          <Avatar sx={{ width: 34, height: 34, borderRadius: "9px", bgcolor: "rgba(255,255,255,0.75)", color }}>{icon}</Avatar>
        </Box>
        {loading ? (
          <Skeleton width={70} height={32} />
        ) : (
          <Typography sx={{ fontWeight: 800, color: "#111827", fontSize: "1.35rem", lineHeight: 1.2 }}>
            {value}
          </Typography>
        )}
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mt: 0.6 }}>
          <Typography sx={{ color: "#111827", fontWeight: 600, fontSize: "0.72rem" }}>
            {loading ? <Skeleton width={100} height={12} /> : caption}
          </Typography>
          {onClick && !loading && (
            <ArrowForwardIcon sx={{ fontSize: 13, color: COLORS.textMuted, opacity: 0.7 }} />
          )}
        </Box>
      </CardContent>
    </Card>
  </Grow>
);

const SectionHeader = ({ icon, title, chipLabel, chipColor = "default" }) => (
  <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2, gap: 1.5, flexWrap: "wrap", minWidth: 0 }}>
    <Stack direction="row" alignItems="center" spacing={1.2} sx={{ minWidth: 0, flex: "1 1 240px" }}>
      <Box sx={{ width: 4, height: 18, borderRadius: "4px", backgroundColor: COLORS.primary }} />
      {icon}
      <Typography sx={{ fontWeight: 800, color: "#111827", fontSize: "0.95rem", minWidth: 0, overflowWrap: "anywhere" }}>{title}</Typography>
    </Stack>
    {chipLabel && (
      <Chip label={chipLabel} size="small" color={chipColor} variant="outlined" sx={{ fontWeight: 700, height: 22, fontSize: "0.68rem" }} />
    )}
  </Box>
);

// ======================================================
// MAIN DASHBOARD COMPONENT
// ======================================================
const Dashboard = ({ managerMode = false }) => {
  const navigate = useWorkspaceNavigate();
  const { user, logout } = useAuth();

  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(5);

  const handleLogout = () => {
    logout();
    navigate("/", { replace: true });
  };

  const fetchDashboard = async () => {
    setLoading(true);
    setError("");

    try {
      const res = managerMode ? (await api.get("/dashboard/manager/overview")).data : await getAdminDashboardStats();
      if (res?.success) setStats(res.data);
      else setError(res?.message || "Failed to load dashboard.");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load dashboard. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const {
    total_leads = 0,
    won_leads = 0,
    active_leads = 0,
    total_revenue = 0,
    total_installed_kw = 0,
    won_capacity_missing_count = 0,
    todays_followups = 0,
    top_performer = "N/A",
    top_performer_count = 0,
    statusBreakdown = [],
    sourcePerformance = [],
    monthlyTrend = [],
    recentLeads = [],
    activityFeed = [],
    teamLeaderboard = [],
  } = stats || {};

  const conversionRate = total_leads > 0 ? ((won_leads / total_leads) * 100).toFixed(1) : "0.0";

  // Dashboard KPI Cards Config
  const statCards = [
    {
      label: "TOTAL LEADS",
      value: total_leads,
      caption: `${active_leads} active in pipeline`,
      icon: <TrendingUpOutlinedIcon sx={{ fontSize: 18 }} />,
      color: COLORS.info,
      softColor: COLORS.infoSoft,
      onClick: () => navigate("/leads"),
    },
    {
      label: "WON LEADS",
      value: won_leads,
      caption: `${conversionRate}% conversion rate`,
      icon: <CheckCircleOutlinedIcon sx={{ fontSize: 18 }} />,
      color: COLORS.success,
      softColor: COLORS.successSoft,
      onClick: () => navigate("/leads?status=Won"),
    },
    {
      label: "WON DEAL VALUE",
      value: formatCompactINR(total_revenue),
      caption: "Quoted value across won deals",
      icon: <AttachMoneyIcon sx={{ fontSize: 18 }} />,
      color: COLORS.warning,
      softColor: COLORS.warningSoft,
      onClick: () => navigate("/leads?status=Won"),
    },
    {
      label: "CAPACITY ON WON DEALS",
      value: won_capacity_missing_count > 0 && Number(total_installed_kw) === 0 ? "Not recorded" : formatCapacity(total_installed_kw),
      caption: won_capacity_missing_count > 0
        ? `Capacity missing for ${won_capacity_missing_count} won ${won_capacity_missing_count === 1 ? "deal" : "deals"}`
        : "Capacity entered on won leads",
      icon: <WbSunnyIcon sx={{ fontSize: 18 }} />,
      color: COLORS.purple,
      softColor: COLORS.purpleSoft,
      onClick: () => navigate("/leads?status=Won"),
    },
    {
      label: "TODAY'S FOLLOWUPS",
      value: `${todays_followups} Pending`,
      caption: "Mandatory followups required today",
      icon: <EventAvailableOutlinedIcon sx={{ fontSize: 18 }} />,
      color: COLORS.danger,
      softColor: COLORS.dangerSoft,
      onClick: () => navigate("/leads/today-followups"),
    },
    {
      label: "TOP PERFORMER (SALES)",
      value: top_performer,
      caption: `${top_performer_count} deals won`,
      icon: <StarsIcon sx={{ fontSize: 18 }} />,
      color: COLORS.secondaryDark,
      softColor: COLORS.secondarySoft,
      onClick: () => navigate(managerMode ? "/team" : "/users"),
    },
  ];

  if (managerMode) {
    statCards.push({label:"CUSTOMERS", value:stats?.operations?.customers ?? "?", caption:"Company customer directory", icon:<PeopleAltOutlinedIcon sx={{fontSize:18}}/>,color:"#0284C7",softColor:"#E0F2FE",onClick:()=>navigate("/manager/customers")});
  }
  if (!managerMode) {
    const op = stats?.operations || {};
    const definitions = [
      ['CUSTOMERS','customers','Customer directory','/customers',PeopleAltOutlinedIcon,'#0284C7','#E0F2FE'],
      ['QUOTATIONS','quotations','All saved quotations','/quotations',ReceiptLongOutlinedIcon,'#7C3AED','#EDE9FE'],
      ['DRAFT QUOTATIONS','draft_quotes','Awaiting finalisation','/quotations',ReceiptLongOutlinedIcon,'#D97706','#FEF3C7'],
      ['ACCEPTED QUOTATIONS','accepted_quotes','Customer-approved offers','/quotations',CheckCircleOutlinedIcon,'#059669','#D1FAE5'],
      ['ISSUED INVOICES','issued_invoices','Finalised billing documents','/invoices',ReceiptLongOutlinedIcon,'#2563EB','#DBEAFE'],
      ['INVOICES WITH BALANCE','unpaid_invoices','Issued invoices awaiting payment','/invoices',AttachMoneyIcon,'#DC2626','#FEE2E2'],
      ['PROJECTS','projects','All non-archived projects','/projects',WbSunnyIcon,'#EA580C','#FFEDD5'],
      ['PENDING SURVEYS','pending_surveys','Scheduled surveys not completed','/leads',EventAvailableOutlinedIcon,'#9333EA','#F3E8FF'],
      ['COMPLETED SURVEYS','completed_surveys','Completed site assessments','/leads',CheckCircleOutlinedIcon,'#0D9488','#CCFBF1'],
      ['UNASSIGNED LEADS','unassigned_leads','Open leads needing an owner','/leads',PersonAddAltOutlinedIcon,'#D97706','#FEF3C7'],
      ['OVERDUE FOLLOW-UPS','overdue_followups','Open leads overdue before today','/leads/today-followups',WarningAmberOutlinedIcon,'#E11D48','#FFE4E6'],
    ];
    definitions.forEach(([label,key,caption,path,Icon,color,softColor]) => statCards.push({label,value:op[key] == null ? '?' : op[key],caption:op[key] == null ? 'Currently unavailable' : caption,icon:<Icon sx={{fontSize:18}}/>,color,softColor,onClick:()=>navigate(path)}));
  }

  return (
    <Box sx={{ p: { xs: 1.5, sm: 2, lg: 3 }, backgroundColor: COLORS.bg, minHeight: "100vh", width: "100%", minWidth: 0, boxSizing: "border-box" }}>
      <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',md:Number(user?.role_id)===1?'minmax(0,1fr) 220px':'1fr'},gap:2.5,mb:3}}>
      <Paper elevation={0} sx={{p:{xs:3,sm:4},minHeight:{xs:230,md:220},borderRadius:3,border:'1px solid #E9EDF5',position:'relative',overflow:'hidden',backgroundImage:'url(/images/solar-dashboard-banner.png)',backgroundColor:'#FFFCF8',backgroundSize:'contain',backgroundRepeat:'no-repeat',backgroundPosition:'right bottom'}}>
        <Box component="img" src="/images/solar-workspace-lines.svg" alt="" aria-hidden="true" sx={{position:'absolute',inset:'0 auto 0 0',width:{xs:'100%',md:'72%'},height:'100%',objectFit:'cover',objectPosition:'left center',pointerEvents:'none',userSelect:'none'}}/>
        <Box sx={{position:'relative',zIndex:1,maxWidth:{xs:'100%',md:'65%'}}}>
          <Stack direction="row" spacing={1.5} alignItems="center"><Avatar sx={{width:48,height:48,bgcolor:'#FFF1E8',color:'#C2410C',borderRadius:2}}><ShieldOutlinedIcon/></Avatar><Typography variant="overline" sx={{fontWeight:800,color:'#111827'}}>YOUR SOLAR WORKSPACE</Typography></Stack>
          <Typography component="h1" sx={{mt:2,fontSize:{xs:24,md:30},fontWeight:800,color:'#111827'}}>{managerMode ? 'Manager Control Center' : 'Admin Control Center'}</Typography>
          <Typography sx={{mt:1,mb:2,color:'#111827'}}>Welcome back, <strong>{user?.full_name || user?.name || 'Admin'}</strong>. Manage your leads, solar projects and business in one place.</Typography>

        </Box>
      </Paper>
      {Number(user?.role_id)===1 && <CompanyEnquiryQR inline/>}
      </Box>

      {error && !loading && (
        <Paper elevation={0} sx={{ p: 2, mb: 2.5, borderRadius: "12px", border: `1px solid ${COLORS.dangerSoft}`, backgroundColor: COLORS.dangerSoft, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2 }}>
          <Stack direction="row" alignItems="center" spacing={1.5}>
            <ErrorOutlineOutlinedIcon sx={{ color: COLORS.danger, fontSize: 20 }} />
            <Typography sx={{ color: "#111827", fontWeight: 600, fontSize: "0.8rem" }}>{error}</Typography>
          </Stack>
          <Button variant="contained" size="small" onClick={fetchDashboard} sx={{ backgroundColor: COLORS.danger, "&:hover": { backgroundColor: "#B91C1C" }, textTransform: "none", fontWeight: 700 }}>
            Retry
          </Button>
        </Paper>
      )}

      {/* STAT CARDS ROW */}
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))", alignItems: "stretch", gap: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 2.5 }, width: "100%", minWidth: 0 }}>
        {statCards.map((s, idx) => (
          <StatCard key={s.label} {...s} loading={loading} index={idx} />
        ))}
      </Box>

      <DashboardCalendar />

      <Fade in={!loading} timeout={500}>
        <Box>
          <AdminCharts stats={stats || {}} loading={loading} managerMode={managerMode}/>

          {/* ROW 3: RECENT LEADS TABLE & ORGANIZATION-WIDE ACTIVITY */}
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", xl: "minmax(0, 1.45fr) minmax(0, 1fr)" }, alignItems: "start", gap: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 2.5 }, width: "100%", minWidth: 0 }}>
            {/* Recent Leads Table (Clickable) */}
            <Paper
              elevation={0}
              sx={{
                minWidth: 0,
                p: { xs: 1.5, sm: 2, lg: 2.5 },
                borderRadius: "16px",
                border: `1px solid ${COLORS.border}`,
                backgroundColor: COLORS.card,
                boxShadow: "0 1px 3px 0 rgba(15, 23, 42, 0.05)",
                display: "flex",
                flexDirection: "column",
              }}
            >
              {/* Header */}
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2, flexWrap: "wrap", gap: 1 }}>
                <Stack direction="row" alignItems="center" spacing={1.2}>
                  <Box sx={{ width: 4, height: 22, borderRadius: "4px", backgroundColor: COLORS.primary }} />
                  <TrendingUpOutlinedIcon sx={{ color: COLORS.primary, fontSize: 22 }} />
                  <Box>
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <Typography sx={{ fontWeight: 800, color: "#111827", fontSize: "0.95rem" }}>
                        Recent Leads
                      </Typography>
                      <Chip
                        label={`${recentLeads.length} latest`}
                        size="small"
                        sx={{
                          height: 20,
                          fontSize: "0.68rem",
                          fontWeight: 700,
                          bgcolor: COLORS.primarySoft,
                          color: COLORS.primary,
                          borderRadius: "6px",
                        }}
                      />
                    </Stack>
                    <Typography sx={{ fontSize: "0.72rem", color: "#111827", mt: 0.2 }}>
                      {managerMode ? "Latest leads assigned to your sales team" : "Your latest leads, owners and current progress"}
                    </Typography>
                  </Box>
                </Stack>

                <Button
                  size="small"
                  onClick={() => navigate("/leads")}
                  endIcon={<ArrowForwardIcon sx={{ fontSize: 13 }} />}
                  sx={{
                    textTransform: "none",
                    fontWeight: 700,
                    fontSize: "0.75rem",
                    color: COLORS.primary,
                    bgcolor: "#F8FAFC",
                    border: `1px solid ${COLORS.border}`,
                    borderRadius: "8px",
                    px: 1.5,
                    py: 0.5,
                    "&:hover": { bgcolor: COLORS.primarySoft, borderColor: COLORS.borderStrong },
                  }}
                >
                  View All Leads
                </Button>
              </Box>

              {/* Encapsulated Table with Rounded Header */}
              <TableContainer
                sx={{
                  borderRadius: "12px",
                  border: `1px solid ${COLORS.border}`,
                  overflowX: "auto",
                  backgroundColor: "#FFFFFF",
                }}
              >
                <Table size="small" sx={{ minWidth: 760, '& th':{backgroundColor:'#F8FAFC !important',color:'#475569 !important',fontSize:'0.65rem !important',letterSpacing:'0.06em',py:1.4}, '& td':{py:1.5}, '& tbody tr:last-child td':{borderBottom:0} }}>
                  <TableHead sx={{ bgcolor: COLORS.primary }}>
                    <TableRow>
                      <TableCell sx={{ color: "#FFFFFF !important", bgcolor: "#0F172A !important", fontWeight: 700, fontSize: "0.72rem", py: 1.2, px: 1.5, letterSpacing: "0.04em", textTransform: "uppercase" }}>
                        Lead
                      </TableCell>
                      <TableCell sx={{ color: "#FFFFFF !important", bgcolor: "#0F172A !important", fontWeight: 700, fontSize: "0.72rem", py: 1.2, px: 1.5, letterSpacing: "0.04em", textTransform: "uppercase" }}>
                        Source
                      </TableCell>
                      <TableCell sx={{ color: "#FFFFFF !important", bgcolor: "#0F172A !important", fontWeight: 700, fontSize: "0.72rem", py: 1.2, px: 1.5, letterSpacing: "0.04em", textTransform: "uppercase" }}>
                        Owner
                      </TableCell>
                      <TableCell sx={{ color: "#FFFFFF !important", bgcolor: "#0F172A !important", fontWeight: 700, fontSize: "0.72rem", py: 1.2, px: 1.5, letterSpacing: "0.04em", textTransform: "uppercase" }}>
                        Status
                      </TableCell>
                      <TableCell align="right" sx={{ color: "#FFFFFF !important", bgcolor: "#0F172A !important", fontWeight: 700, fontSize: "0.72rem", py: 1.2, px: 1.5, letterSpacing: "0.04em", textTransform: "uppercase" }}>
                        Quote value
                      </TableCell>
                      <TableCell align="center" sx={{ color: "#FFFFFF !important", bgcolor: "#0F172A !important", fontWeight: 700, fontSize: "0.72rem", py: 1.2, px: 1, width: 44 }}>
                        
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {loading ? (
                      Array.from(new Array(5)).map((_, i) => (
                        <TableRow key={i}>
                          <TableCell sx={{ py: 1.2, px: 1.5 }}><Skeleton width="80%" height={24} /></TableCell>
                          <TableCell sx={{ py: 1.2, px: 1.5 }}><Skeleton width={65} height={22} /></TableCell>
                          <TableCell sx={{ py: 1.2, px: 1.5 }}><Skeleton width={90} height={24} /></TableCell>
                          <TableCell sx={{ py: 1.2, px: 1.5 }}><Skeleton variant="rounded" width={95} height={22} /></TableCell>
                          <TableCell align="right" sx={{ py: 1.2, px: 1.5 }}><Skeleton width={55} sx={{ ml: "auto" }} /></TableCell>
                          <TableCell align="center" sx={{ py: 1.2, px: 1 }}><Skeleton width={20} height={20} /></TableCell>
                        </TableRow>
                      ))
                    ) : recentLeads.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} align="center" sx={{ py: 5, color: COLORS.textSecondary, border: 0 }}>
                          <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
                            <TrendingUpOutlinedIcon sx={{ fontSize: 32, color: COLORS.textMuted }} />
                            <Typography sx={{ fontWeight: 700, fontSize: "0.85rem", color: "#111827" }}>
                              No Leads Created Yet
                            </Typography>
                            <Typography sx={{ fontSize: "0.75rem", color: "#111827" }}>
                              New leads captured or uploaded will appear here.
                            </Typography>
                          </Box>
                        </TableCell>
                      </TableRow>
                    ) : (
                      recentLeads
                        .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                        .map((lead, index) => {
                          const statusStyle = STATUS_STYLES[lead.status] || {
                            bg: "#F8FAFC",
                            color: "#64748B",
                            border: "#E2E8F0",
                            dot: "#94A3B8",
                          };
                          const customerInitial = (lead.customer_name || "L").trim().charAt(0).toUpperCase();

                          return (
                            <TableRow
                              key={lead.id}
                              hover
                              onClick={() => navigate("/leads")}
                              sx={{
                                cursor: "pointer",
                                backgroundColor:index%2===0?'#FFFFFF':'#FAFBFD',
                                transition: "all 0.15s ease",
                                "&:hover": { backgroundColor: "#FFF7ED !important" },
                                "& td": { borderBottom: `1px solid ${COLORS.border}` },
                              }}
                            >
                              {/* 1. Lead Info */}
                              <TableCell sx={{ py: 1.1, px: 1.5, minWidth: 170 }}>
                                <Box sx={{ display: "flex", alignItems: "center", gap: 1.2 }}>
                                  <Avatar
                                    sx={{
                                      width: 36,
                                      height: 36,
                                      borderRadius: "8px",
                                      bgcolor: ['#DBEAFE','#EDE9FE','#D1FAE5','#FFEDD5'][index%4],
                                      color: ['#2563EB','#7C3AED','#059669','#C2410C'][index%4],
                                      fontSize: "0.8rem",
                                      fontWeight: 800,
                                      flexShrink: 0,
                                      border: `1px solid ${COLORS.border}`,
                                    }}
                                  >
                                    {customerInitial}
                                  </Avatar>
                                  <Box sx={{ minWidth: 0 }}>
                                    <Typography
                                      sx={{
                                        fontWeight: 700,
                                        color: "#111827",
                                        fontSize: "0.82rem",
                                        lineHeight: 1.2,
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      {lead.customer_name || "Unnamed"}
                                    </Typography>
                                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.6, mt: 0.3 }}>
                                      <Typography
                                        component="span"
                                        sx={{
                                          fontFamily: "monospace",
                                          fontWeight: 700,
                                          fontSize: "0.68rem",
                                          color: "#111827",
                                          bgcolor: "#F1F5F9",
                                          px: 0.6,
                                          py: 0.15,
                                          borderRadius: "4px",
                                          border: "1px solid #E2E8F0",
                                        }}
                                      >
                                        {lead.lead_code || `LD${String(lead.id).padStart(6, "0")}`}
                                      </Typography>
                                      {lead.required_kw ? (
                                        <Typography sx={{ fontSize: "0.68rem", color: "#111827", fontWeight: 500 }}>
                                          • {lead.required_kw} kW
                                        </Typography>
                                      ) : null}
                                    </Box>
                                  </Box>
                                </Box>
                              </TableCell>

                              {/* 2. Source */}
                              <TableCell sx={{ py: 1.1, px: 1.5, whiteSpace: "nowrap" }}>
                                {getSourceBadge(lead.lead_source)}
                              </TableCell>

                              {/* 3. Sales Rep */}
                              <TableCell sx={{ py: 1.1, px: 1.5, whiteSpace: "nowrap" }}>
                                {lead.assigned_to_name ? (
                                  <Stack direction="row" alignItems="center" spacing={1}>
                                    <Avatar
                                      sx={{
                                        width: 26,
                                        height: 26,
                                        fontSize: "0.68rem",
                                        fontWeight: 700,
                                        bgcolor: COLORS.primary,
                                        color: "#FFFFFF",
                                        flexShrink: 0,
                                      }}
                                    >
                                      {getInitials(lead.assigned_to_name)}
                                    </Avatar>
                                    <Box>
                                      <Typography sx={{ fontSize: "0.78rem", fontWeight: 700, color: "#111827", lineHeight: 1.1 }}>
                                        {lead.assigned_to_name}
                                      </Typography>
                                      <Typography sx={{ fontSize: "0.65rem", color: "#111827" }}>
                                        Owner
                                      </Typography>
                                    </Box>
                                  </Stack>
                                ) : (
                                  <Chip
                                    size="small"
                                    icon={<WarningAmberOutlinedIcon sx={{ fontSize: "12px !important", color: "#EF4444" }} />}
                                    label="Unassigned"
                                    sx={{
                                      height: 22,
                                      fontSize: "0.68rem",
                                      fontWeight: 700,
                                      bgcolor: "#FFF7ED",
                                      color: "#DC2626",
                                      border: "1px solid #FED7AA",
                                      borderRadius: "6px",
                                    }}
                                  />
                                )}
                              </TableCell>

                              {/* 4. Status */}
                              <TableCell sx={{ py: 1.1, px: 1.5, whiteSpace: "nowrap" }}>
                                <Box
                                  sx={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 0.7,
                                    px: 1.1,
                                    py: 0.35,
                                    borderRadius: "20px",
                                    bgcolor: statusStyle.bg,
                                    color: statusStyle.color,
                                    border: `1px solid ${statusStyle.border || statusStyle.bg}`,
                                    fontSize: "0.7rem",
                                    fontWeight: 700,
                                    boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
                                  }}
                                >
                                  <Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: statusStyle.dot || statusStyle.color }} />
                                  <span>{lead.status}</span>
                                </Box>
                              </TableCell>

                              {/* 5. Value */}
                              <TableCell align="right" sx={{ py: 1.1, px: 1.5, whiteSpace: "nowrap" }}>
                                {lead.quotation_amount ? (
                                  <Box sx={{ textAlign: "right" }}>
                                    <Typography
                                      sx={{
                                        fontWeight: 800,
                                        color: "#111827",
                                        fontSize: "0.82rem",
                                        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
                                        lineHeight: 1.2,
                                      }}
                                    >
                                      {formatCompactINR(lead.quotation_amount)}
                                    </Typography>
                                    <Typography sx={{ fontSize: "0.65rem", color: "#111827", fontWeight: 500 }}>
                                      Quotation
                                    </Typography>
                                  </Box>
                                ) : (
                                  <Typography sx={{ color: "#111827", fontSize: "0.82rem", fontWeight: 500 }}>
                                    -
                                  </Typography>
                                )}
                              </TableCell>

                              {/* 6. Quick Action */}
                              <TableCell align="center" sx={{ py: 1.1, px: 1, width: 40 }}>
                                <Button size="small" variant="outlined" aria-label={`View ${lead.customer_name || 'lead'}`} endIcon={<ArrowForwardIcon sx={{fontSize:13}}/>} onClick={e=>{e.stopPropagation();navigate('/leads');}} sx={{minWidth:64,fontSize:'0.7rem',px:1.25,py:0.5,borderRadius:1.5,borderColor:'#E2E8F0',color:'#111827',bgcolor:'#FFFFFF'}}>View</Button>
                              </TableCell>
                            </TableRow>
                          );
                        })
                    )}
                  </TableBody>
                </Table>
              </TableContainer>

              {/* Table Footer with Pagination */}
              {!loading && recentLeads.length > 0 && (
                <Box
                  sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    mt: 1.5,
                    pt: 1,
                    px: 0.5,
                    flexWrap: "wrap",
                    gap: 1,
                  }}
                >
                  <Typography sx={{ fontSize: "0.72rem", color: "#111827", fontWeight: 500 }}>
                    Showing <strong>{Math.min(recentLeads.length, page * rowsPerPage + 1)}-{Math.min(recentLeads.length, (page + 1) * rowsPerPage)}</strong> of <strong>{recentLeads.length}</strong> leads
                  </Typography>

                  <TablePagination
                    rowsPerPageOptions={[5, 10]}
                    component="div"
                    count={recentLeads.length}
                    rowsPerPage={rowsPerPage}
                    page={page}
                    onPageChange={(e, newPage) => setPage(newPage)}
                    onRowsPerPageChange={(e) => {
                      setRowsPerPage(parseInt(e.target.value, 10));
                      setPage(0);
                    }}
                    sx={{
                      border: "none",
                      "& .MuiTablePagination-toolbar": { minHeight: 32, p: 0 },
                      "& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows": { fontSize: "0.72rem", color: COLORS.textSecondary },
                      "& .MuiTablePagination-select": { fontSize: "0.72rem", py: 0.3 },
                      "& .MuiTablePagination-actions": { ml: 1 },
                      "& .MuiIconButton-root": { p: 0.5 },
                    }}
                  />
                </Box>
              )}
            </Paper>

            {/* Organization-wide Activity Feed */}
            <Paper elevation={0} sx={{ minWidth: 0, p: { xs: 2, sm: 2.5 }, borderRadius: "16px", border: `1px solid ${COLORS.border}`, backgroundColor: COLORS.card }}>
              <SectionHeader icon={<HistoryIcon sx={{ color: COLORS.primary, fontSize: 20 }} />} title={managerMode ? "Sales Team Activity" : "Organization-wide Activity"} chipLabel="Live Stream" chipColor="primary" />

              {loading ? (
                <Stack spacing={1.2}>{Array.from(new Array(4)).map((_, i) => <Skeleton key={i} variant="rounded" height={60} sx={{ borderRadius: "10px" }} />)}</Stack>
              ) : activityFeed.length === 0 ? (
                <Typography sx={{ color: "#111827", fontSize: "0.82rem", textAlign: "center", py: 4 }}>No activity recorded yet.</Typography>
              ) : (
                <Box sx={{ display: "flex", flexDirection: "column", gap: 1.2, maxHeight: 380, overflowY: "auto", minWidth: 0, pr: 0.5 }}>
                  {activityFeed.map((log) => {
                    const { icon: ActionIcon, color, soft } = getActionStyle(log.action_type);
                    return (
                      <Box key={log.id} sx={{ p: 1.3, borderRadius: "10px", backgroundColor: "#F8FAFC", border: `1px solid ${COLORS.border}`, display: "flex", gap: 1.2 }}>
                        <Box sx={{ width: 32, height: 32, borderRadius: "9px", backgroundColor: soft, color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          <ActionIcon sx={{ fontSize: "1rem" }} />
                        </Box>
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Stack direction="row" justifyContent="space-between" alignItems="center">
                            <Typography sx={{ fontWeight: 700, fontSize: "0.78rem", color }}>{log.action_type}</Typography>
                            <Typography sx={{ fontSize: "0.68rem", color: "#111827" }}>{formatRelativeTime(log.created_at)}</Typography>
                          </Stack>
                          <Typography sx={{ fontWeight: 700, fontSize: "0.8rem", color: "#111827" }}>
                            {log.customer_name || "Lead"} ({log.lead_code || "-"})
                          </Typography>
                          {log.remark && <Typography sx={{ fontSize: "0.75rem", color: "#111827", fontStyle: "italic" }}>"{log.remark}"</Typography>}
                          <Typography sx={{ fontSize: "0.68rem", color: "#111827", mt: 0.2 }}>By {log.performed_by_name || "System"}</Typography>
                        </Box>
                      </Box>
                    );
                  })}
                </Box>
              )}
            </Paper>
          </Box>
        </Box>
      </Fade>
    </Box>
  );
};

export default Dashboard;
