import { useNavigate } from 'react-router-dom';
import {brandPrintHtml,loadCompanyBranding,companyLogoData} from '../../utils/companyDocumentBranding';
import { uiColors } from '../../theme/tokens';
// ======================================================
// 1. IMPORTS
// ======================================================
import React, { useState, useEffect, useCallback, useMemo } from "react";
import usePlanFeatures from "../../hooks/usePlanFeatures";
import * as XLSX from "xlsx";
import {
  Box,
  Typography,
  Paper,
  Button,
  TextField,
  MenuItem,
  IconButton,
  Tooltip,
  Chip,
  Avatar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Skeleton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  InputAdornment,
  Switch,
  CircularProgress,
  Snackbar,
  Alert,
  Slide,
  Breadcrumbs,
  Stack,
  Select,
  Card,
  CardContent,
  Grid,
  ToggleButton,
  ToggleButtonGroup,
  Divider,
} from "@mui/material";

// Material UI Icons
import AddIcon from "@mui/icons-material/Add";
import SearchIcon from "@mui/icons-material/Search";
import FilterListOffIcon from "@mui/icons-material/FilterListOff";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineOutlinedIcon from "@mui/icons-material/DeleteOutlineOutlined";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import PersonOffOutlinedIcon from "@mui/icons-material/PersonOffOutlined";
import CloseIcon from "@mui/icons-material/Close";
import CheckCircleOutlineOutlinedIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import ErrorOutlineOutlinedIcon from "@mui/icons-material/ErrorOutlineOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import WarningAmberOutlinedIcon from "@mui/icons-material/WarningAmberOutlined";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import PersonAddAlt1OutlinedIcon from "@mui/icons-material/PersonAddAlt1Outlined";
import MailOutlineRoundedIcon from "@mui/icons-material/MailOutlineRounded";
import CallOutlinedIcon from "@mui/icons-material/CallOutlined";
import BadgeIcon from "@mui/icons-material/Badge";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import EventOutlinedIcon from "@mui/icons-material/EventOutlined";
import LoginOutlinedIcon from "@mui/icons-material/LoginOutlined";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import GridViewOutlinedIcon from "@mui/icons-material/GridViewOutlined";
import ViewListOutlinedIcon from "@mui/icons-material/ViewListOutlined";
import PictureAsPdfOutlinedIcon from "@mui/icons-material/PictureAsPdfOutlined";
import TableChartOutlinedIcon from "@mui/icons-material/TableChartOutlined";
import SortRoundedIcon from "@mui/icons-material/SortRounded";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";

// Services (API Layer)
import {
  getUsers,
  createUser,
  getUserById,
  updateUser,
  updateUserStatus,
  deleteUser,
} from "../../services/userServices";

import { getSettings } from "../../services/settingsService";

// ======================================================
// 2. CONSTANTS & DESIGN SYSTEM
// ======================================================
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace("/api", "") ||
  "http://localhost:5000";

const ROLE_SUPER_ADMIN = 1;
const ROLE_MANAGER = 2;
const ROLE_SALES = 3;
const ROLE_SITE_ENGINEER = 4;

const STATUS_ACTIVE = "Active";
const STATUS_INACTIVE = "Inactive";

const COLORS = {
  primary: uiColors.primary,
  primaryDark: uiColors.primaryDark,
  primarySoft: "#E6F0FA",
  accentGold: "#F59E0B",
  bg: "#F8FAFC",
  card: "#FFFFFF",
  border: "#E2E8F0",
  borderStrong: "#CBD5E1",
  textPrimary: "#111827",
  textSecondary: "#374151",
  textMuted: "#94A3B8",
  success: "#16A34A",
  successSoft: "#DCFCE7",
  warning: "#D97706",
  warningSoft: "#FEF3C7",
  danger: "#DC2626",
  dangerSoft: "#FEE2E2",
  purple: "#9333EA",
  purpleSoft: "#F3E8FF",
  cyan: "#0284C7",
  cyanSoft: "#E0F2FE",
};

const SlideTransition = React.forwardRef((props, ref) => (
  <Slide ref={ref} {...props} direction="up" />
));

const customScrollbarSx = {
  "&::-webkit-scrollbar": {
    width: "6px",
    height: "6px",
  },
  "&::-webkit-scrollbar-track": {
    backgroundColor: "#F1F5F9",
    borderRadius: "4px",
  },
  "&::-webkit-scrollbar-thumb": {
    backgroundColor: "#94A3B8",
    borderRadius: "4px",
  },
  "&::-webkit-scrollbar-thumb:hover": {
    backgroundColor: COLORS.primary,
  },
};

const cardSx = {
  borderRadius: "12px",
  border: `1px solid ${COLORS.border}`,
  backgroundColor: COLORS.card,
  boxShadow: "none",
};

const primaryButtonSx = {
  height: 36,
  borderRadius: "6px",
  textTransform: "none",
  fontWeight: 700,
  fontSize: "0.78rem",
  px: 2,
  backgroundColor: COLORS.primary,
  whiteSpace: "nowrap",
  "&:hover": {
    backgroundColor: COLORS.primaryDark,
  },
};

const outlinedButtonSx = {
  height: 36,
  borderRadius: "6px",
  textTransform: "none",
  fontWeight: 700,
  fontSize: "0.78rem",
  px: 1.8,
  borderColor: COLORS.border,
  backgroundColor: COLORS.card,
  color: COLORS.textPrimary,
  whiteSpace: "nowrap",
  "&:hover": { borderColor: COLORS.primary, backgroundColor: "#F1F5F9" },
};

const iconSquareBtnSx = {
  width: 36,
  height: 36,
  borderRadius: "6px",
  border: `1px solid ${COLORS.border}`,
  color: COLORS.primary,
  backgroundColor: "#F1F5F9",
  "&:hover": { borderColor: COLORS.primary, backgroundColor: "#E2E8F0" },
};

const controlSx = {
  "& .MuiOutlinedInput-root": {
    borderRadius: "6px",
    backgroundColor: COLORS.card,
    height: "36px",
    fontSize: "0.78rem",
    color: COLORS.textPrimary,
    "& fieldset": { borderColor: COLORS.border },
    "&:hover fieldset": { borderColor: COLORS.borderStrong },
    "&.Mui-focused fieldset": { borderColor: COLORS.primary, borderWidth: "1.5px" },
  },
  "& .MuiSelect-select": { display: "flex", alignItems: "center", fontSize: "0.78rem" },
};

const FieldLabel = ({ children }) => (
  <Typography
    sx={{
      fontSize: "0.68rem",
      fontWeight: 800,
      color: "#111827",
      textTransform: "uppercase",
      letterSpacing: "0.04em",
      mb: 0.5,
    }}
  >
    {children}
  </Typography>
);

const getRoleChipByName = (roleName) => {
  const label = roleName || "Unassigned";
  const nameLower = label.toLowerCase();
  if (nameLower.includes("admin")) return { label, bg: COLORS.primarySoft, color: COLORS.primaryDark };
  if (nameLower.includes("manager")) return { label, bg: COLORS.warningSoft, color: COLORS.warning };
  if (nameLower.includes("engineer")) return { label, bg: COLORS.cyanSoft, color: COLORS.cyan };
  return { label, bg: COLORS.successSoft, color: COLORS.success };
};

const getRoleLabel = (roleId) => {
  const id = Number(roleId);
  if (id === ROLE_SUPER_ADMIN) return "Super Admin";
  if (id === ROLE_MANAGER) return "Manager";
  if (id === ROLE_SITE_ENGINEER) return "Site Engineer";
  return "Sales Representative";
};

const getCurrentUserId = () => {
  if (typeof window === "undefined") return null;
  try {
    const rawUser =
      localStorage.getItem("user") ||
      localStorage.getItem("authUser") ||
      localStorage.getItem("currentUser") ||
      sessionStorage.getItem("user");
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      const id = parsed?.id ?? parsed?.user_id ?? parsed?.userId ?? null;
      if (id !== null && id !== undefined) return id;
    }
  } catch (e) {}
  return null;
};

const SELF_ACTION_TOOLTIP = "You cannot modify your own account.";

const circleActionSx = (color, soft) => ({
  width: 28,
  height: 28,
  borderRadius: "6px",
  color,
  backgroundColor: soft,
  p: 0.3,
  "&:hover": {
    backgroundColor: color,
    color: "#FFFFFF",
  },
});

const disabledCircleActionSx = {
  width: 28,
  height: 28,
  borderRadius: "6px",
  color: COLORS.textMuted,
  backgroundColor: "#F1F5F9",
  cursor: "not-allowed",
  pointerEvents: "none",
  opacity: 0.6,
  p: 0.3,
};

const SectionTitle = ({ children }) => (
  <Typography
    sx={{
      fontSize: "0.72rem",
      fontWeight: 800,
      color: "#111827",
      textTransform: "uppercase",
      letterSpacing: "0.04em",
      pb: 0.8,
      mb: 0.2,
      borderBottom: `1px solid ${COLORS.border}`,
    }}
  >
    {children}
  </Typography>
);

// ======================================================
// EXPORT HELPERS (EXCEL & PROFESSIONAL PDF WITH SETTINGS LOGO & META)
// ======================================================
const exportUsersToExcel = (rows) => {
  if (!rows || !rows.length) return;
  const formattedData = rows.map((r, idx) => ({
    "S.No": idx + 1,
    "Full Name": r.full_name || "",
    "Username": r.username || "",
    "Email Address": r.email || "",
    "Phone Number": r.phone || "N/A",
    "Role": r.role_name || "",
    "Reporting Manager": r.manager_name || "None",
    "Account Status": r.status || "",
    "Created Date": r.created_at ? new Date(r.created_at).toLocaleDateString("en-GB") : "",
  }));

  const worksheet = XLSX.utils.json_to_sheet(formattedData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Users Directory");
  XLSX.writeFile(workbook, `Solar_CRM_Users_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

const exportUsersToPdf = async (rows, companyData) => {
  if (!rows || !rows.length) return;

  const dateStr = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const compName = companyData?.company_name || "Solar CRM";
  const compEmail = companyData?.company_email || "";
  const compPhone = companyData?.company_phone || "";
  const compWebsite = companyData?.website || "";
  const compAddressParts = [
    companyData?.address,
    companyData?.city,
    companyData?.state,
    companyData?.pincode || companyData?.zip_code,
  ].filter(Boolean);
  const compAddress = compAddressParts.join(", ");
  const compGst = companyData?.gst_number ? `GSTIN: ${companyData.gst_number}` : "";

  const logoFile = companyData?.company_logo;
  const logoUrl = logoFile
    ? logoFile.startsWith("http")
      ? logoFile
      : `${API_BASE_URL}/uploads/company/${logoFile}`
    : null;

  const printWindow = window.open("", "_blank");
  if (!printWindow) return;

  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>${compName} - User Management Report</title>
        <style>
          @page {
            size: A4 portrait;
            margin: 15mm;
          }
          body {
            font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
            margin: 0;
            padding: 20px;
            color: #0F172A;
            background: #ffffff;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .header-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 16px;
            border-bottom: 2px solid #0F172A;
            padding-bottom: 14px;
          }
          .brand-cell {
            vertical-align: middle;
            width: 50%;
          }
          .logo-img {
            max-height: 52px;
            max-width: 200px;
            object-fit: contain;
            margin-bottom: 4px;
          }
          .brand-title {
            font-size: 22px;
            font-weight: 800;
            color: #0F172A;
            letter-spacing: -0.5px;
          }
          .brand-subtitle {
            font-size: 11px;
            color: #64748B;
            font-weight: 700;
            letter-spacing: 0.05em;
            text-transform: uppercase;
            margin-top: 4px;
          }
          .meta-cell {
            text-align: right;
            vertical-align: middle;
            font-size: 10.5px;
            color: #475569;
            line-height: 1.5;
            width: 50%;
          }
          .meta-cell strong {
            color: #0F172A;
            font-size: 12px;
          }
          .doc-bar {
            background: #0F172A;
            color: #ffffff;
            padding: 8px 14px;
            border-radius: 6px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 16px;
          }
          .doc-title {
            font-size: 12px;
            font-weight: 800;
            letter-spacing: 0.05em;
            text-transform: uppercase;
          }
          .doc-date {
            font-size: 11px;
            opacity: 0.9;
          }
          .stats-bar {
            display: table;
            width: 100%;
            background: #F8FAFC;
            border: 1px solid #E2E8F0;
            border-radius: 8px;
            margin-bottom: 18px;
          }
          .stat-cell {
            display: table-cell;
            padding: 10px 14px;
            border-right: 1px solid #E2E8F0;
          }
          .stat-cell:last-child {
            border-right: none;
          }
          .stat-label {
            font-size: 9px;
            text-transform: uppercase;
            font-weight: 800;
            color: #64748B;
            letter-spacing: 0.04em;
          }
          .stat-val {
            font-size: 16px;
            font-weight: 800;
            color: #0F172A;
            margin-top: 2px;
          }
          table.data-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 10.5px;
            margin-bottom: 24px;
          }
          table.data-table th {
            background-color: #0F172A;
            color: #ffffff;
            font-weight: 800;
            text-align: left;
            padding: 8px 10px;
            font-size: 9.5px;
            text-transform: uppercase;
            letter-spacing: 0.04em;
          }
          table.data-table td {
            padding: 8px 10px;
            border-bottom: 1px solid #E2E8F0;
          }
          table.data-table tr:nth-child(even) {
            background-color: #F8FAFC;
          }
          .badge {
            display: inline-block;
            padding: 2px 7px;
            border-radius: 4px;
            font-size: 9px;
            font-weight: 800;
            text-transform: uppercase;
          }
          .badge-active { background: #DCFCE7; color: #16A34A; }
          .badge-inactive { background: #FEE2E2; color: #DC2626; }
          .badge-role { background: #E6F0FA; color: #020617; }
          .footer-box {
            border-top: 2px solid #E2E8F0;
            padding-top: 10px;
            margin-top: 20px;
            font-size: 9.5px;
            color: #64748B;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }
          .footer-company {
            font-weight: 700;
            color: #0F172A;
          }
          @media print {
            body { padding: 0; }
            button { display: none; }
          }
        </style>
      </head>
      <body>
        <table class="header-table">
          <tr>
            <td class="brand-cell">
              ${
                logoUrl
                  ? `<img src="${logoUrl}" class="logo-img" alt="${compName}" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';" />
                     <div class="brand-title" style="display:none;">${compName}</div>`
                  : `<div class="brand-title">${compName}</div>`
              }
              <div class="brand-subtitle">USER MANAGEMENT DIRECTORY REPORT</div>
            </td>
            <td class="meta-cell">
              <strong>${compName}</strong><br/>
              ${compAddress ? `${compAddress}<br/>` : ""}
              ${compEmail ? `Email: ${compEmail} ` : ""}${compPhone ? `| Ph: ${compPhone}` : ""}<br/>
              ${compWebsite ? `Web: ${compWebsite} ` : ""}${compGst ? `| ${compGst}` : ""}
            </td>
          </tr>
        </table>

        <div class="doc-bar">
          <span class="doc-title">Team User Directory</span>
          <span class="doc-date">Generated on ${dateStr}</span>
        </div>

        <div class="stats-bar">
          <div class="stat-cell">
            <div class="stat-label">Total Users Listed</div>
            <div class="stat-val">${rows.length}</div>
          </div>
          <div class="stat-cell">
            <div class="stat-label">Active Accounts</div>
            <div class="stat-val" style="color: #16A34A;">${rows.filter((r) => r.status === STATUS_ACTIVE).length}</div>
          </div>
          <div class="stat-cell">
            <div class="stat-label">Inactive Accounts</div>
            <div class="stat-val" style="color: #DC2626;">${rows.filter((r) => r.status === STATUS_INACTIVE).length}</div>
          </div>
          <div class="stat-cell">
            <div class="stat-label">Report Type</div>
            <div class="stat-val" style="font-size: 13px; margin-top: 4px;">Official CRM Export</div>
          </div>
        </div>

        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 30px;">#</th>
              <th>Full Name</th>
              <th>Username</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Role</th>
              <th>Manager</th>
              <th>Status</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (r, idx) => `
              <tr>
                <td>${idx + 1}</td>
                <td><strong>${r.full_name || ""}</strong></td>
                <td>@${r.username || ""}</td>
                <td>${r.email || ""}</td>
                <td>${r.phone || "N/A"}</td>
                <td><span class="badge badge-role">${r.role_name || "Sales"}</span></td>
                <td>${r.manager_name || "None"}</td>
                <td>
                  <span class="badge ${r.status === STATUS_ACTIVE ? "badge-active" : "badge-inactive"}">
                    ${r.status || "N/A"}
                  </span>
                </td>
                <td>${r.created_at ? new Date(r.created_at).toLocaleDateString("en-GB") : "N/A"}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>

        <div class="footer-box">
          <div>
            <span class="footer-company">${compName}</span> — System Generated Report (Confidential)
          </div>
          <div>
            ${compWebsite ? compWebsite : "Solar CRM"} | ${dateStr}
          </div>
        </div>

        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 300);
          };
        </script>
      </body>
    </html>
  `;

  try { companyData=await loadCompanyBranding(); } catch { if(!companyData){printWindow.close();return;} }
  printWindow.document.write(brandPrintHtml(htmlContent,companyData,{logoSrc:await companyLogoData(companyData),title:'User management directory'}));
  printWindow.document.close();
};

// ======================================================
// MAIN COMPONENT
// ======================================================
const Users = () => {
  const navigate = useNavigate();
  const { can, features } = usePlanFeatures();

  const [usersList, setUsersList] = useState([]);
  const [managersList, setManagersList] = useState([]);
  const [companySettings, setCompanySettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);

  const [stats, setStats] = useState({
    totalUsers: 0,
    activeOnPage: 0,
    inactiveOnPage: 0,
    uniqueRoleNames: [],
  });

  // View Mode: 'grid' or 'list'
  const [viewMode, setViewMode] = useState("list");

  // Filters & Sorting State
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get('search') || '');
  const globalSearchLocation = useSearchLocation();
  useEffect(() => { const value=new URLSearchParams(globalSearchLocation.search).get('search'); if(value!==null)setSearch(value); }, [globalSearchLocation.search]);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortBy, setSortBy] = useState("newest");

  // Pagination
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(12);

  // Dialog / Modal Popup State (Add User & Edit User)
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState("add"); // "add" | "edit"
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Form State
  const [userForm, setUserForm] = useState({
    full_name: "",
    username: "",
    email: "",
    phone: "",
    password: "",
    confirm_password: "",
    role_id: ROLE_SALES,
    manager_id: "",
    profile_image: null,
  });
  const [formErrors, setFormErrors] = useState({});

  // View Details Modal State
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [viewDetails, setViewDetails] = useState(null);

  // Delete Dialog State
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Toast Snackbar State
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success",
  });

  const currentUserId = useMemo(() => getCurrentUserId(), []);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(0);
    }, 350);
    return () => clearTimeout(handler);
  }, [search]);

  const [availableRoles, setAvailableRoles] = useState([]);

  useEffect(() => {
    fetchManagersDropdown();
    fetchCompanySettingsData();
    fetchRolesList();
  }, []);

  const fetchRolesList = async () => {
    try {
      const res = await fetch("/api/roles", {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setAvailableRoles(data.data);
      }
    } catch (e) {
      console.error("Failed to load roles list in Users:", e);
    }
  };

  useEffect(() => {
    fetchUsersData();
  }, [page, rowsPerPage, debouncedSearch, roleFilter, statusFilter]);

  const fetchCompanySettingsData = async () => {
    try {
      const res = await getSettings();
      const data = res?.data?.data || res?.data || {};
      setCompanySettings(data);
    } catch (e) {
      console.error("Failed to fetch settings for PDF", e);
    }
  };

  const fetchManagersDropdown = async () => {
    try {
      const res = await getUsers({ limit: 100 });
      const data = res?.data?.data || [];
      const filtered = data.filter(
        (u) => u.role_id === ROLE_MANAGER || u.role_id === ROLE_SUPER_ADMIN
      );
      setManagersList(Array.isArray(filtered) ? filtered : []);
    } catch (e) {
      console.error("Failed to load managers dropdown", e);
    }
  };

  const fetchUsersData = useCallback(async () => {
    try {
      setLoading(true);
      const params = {
        page: page + 1,
        limit: rowsPerPage,
        search: debouncedSearch || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
      };

      const res = await getUsers(params);
      const payload = res?.data || {};
      const userArray = Array.isArray(payload.data) ? payload.data : [];
      const totalRecords = payload.pagination?.totalRecords ?? userArray.length;

      setUsersList(userArray);
      setTotalCount(totalRecords);

      const uniqueRoleNames = Array.from(
        new Set(userArray.map((u) => u.role_name).filter(Boolean))
      );
      setStats({
        totalUsers: totalRecords,
        activeOnPage: userArray.filter((u) => u.status === STATUS_ACTIVE).length,
        inactiveOnPage: userArray.filter((u) => u.status === STATUS_INACTIVE).length,
        uniqueRoleNames,
      });
    } catch (err) {
      showNotification(err.response?.data?.message || "Failed to load users list.", "error");
    } finally {
      setLoading(false);
    }
  }, [page, rowsPerPage, debouncedSearch, roleFilter, statusFilter]);

  // Client-side Sorted Users
  const processedUsers = useMemo(() => {
    let sorted = [...usersList];
    if (sortBy === "name_asc") {
      sorted.sort((a, b) => (a.full_name || "").localeCompare(b.full_name || ""));
    } else if (sortBy === "name_desc") {
      sorted.sort((a, b) => (b.full_name || "").localeCompare(a.full_name || ""));
    } else if (sortBy === "oldest") {
      sorted.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    } else {
      // "newest"
      sorted.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }
    return sorted;
  }, [usersList, sortBy]);

  const handleRefresh = async () => {
    await Promise.all([fetchUsersData(), fetchManagersDropdown(), fetchCompanySettingsData()]);
    showNotification("User directory refreshed.", "info");
  };

  const buildUserPayload = () => {
    const isSales = Number(userForm.role_id) === ROLE_SALES;
    const payload = {
      role_id: Number(userForm.role_id),
      manager_id: isSales ? userForm.manager_id || null : null,
      full_name: userForm.full_name.trim(),
      username: userForm.username.trim(),
      email: userForm.email.trim(),
      phone: userForm.phone.trim(),
    };
    if (modalMode === "add") {
      payload.password = userForm.password;
    }
    return payload;
  };

  const handleSaveUser = async () => {
    if (!validateForm()) return;

    try {
      setFormSubmitting(true);
      const payload = buildUserPayload();

      if (modalMode === "add") {
        await createUser(payload);
        showNotification("New team member added successfully!", "success");
      } else {
        await updateUser(selectedUserId, payload);
        showNotification("User details updated successfully!", "success");
      }

      setUserModalOpen(false);
      await fetchUsersData();
      await fetchManagersDropdown();
    } catch (err) {
      const serverMessage =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        "Failed to save user details.";
      showNotification(serverMessage, "error");

      // Auto-highlight problematic field in the modal
      const lower = serverMessage.toLowerCase();
      if (lower.includes("email")) {
        setFormErrors((prev) => ({ ...prev, email: serverMessage }));
      } else if (lower.includes("username")) {
        setFormErrors((prev) => ({ ...prev, username: serverMessage }));
      } else if (lower.includes("phone")) {
        setFormErrors((prev) => ({ ...prev, phone: serverMessage }));
      } else if (lower.includes("manager")) {
        setFormErrors((prev) => ({ ...prev, manager_id: serverMessage }));
      }
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleToggleStatus = async (userObj) => {
    const isActive = userObj.status === STATUS_ACTIVE;
    const newStatus = isActive ? STATUS_INACTIVE : STATUS_ACTIVE;

    try {
      await updateUserStatus(userObj.id, { status: newStatus });
      showNotification(
        `User ${newStatus === STATUS_ACTIVE ? "activated" : "deactivated"} successfully!`,
        "success"
      );
      await fetchUsersData();
    } catch (err) {
      showNotification(err.response?.data?.message || "Failed to update status.", "error");
    }
  };

  const handleConfirmDelete = async () => {
    if (!userToDelete) return;
    try {
      setDeleting(true);
      await deleteUser(userToDelete.id);
      showNotification("User account deleted successfully.", "success");
      setDeleteDialogOpen(false);
      setUserToDelete(null);
      await fetchUsersData();
      await fetchManagersDropdown();
    } catch (err) {
      showNotification(err.response?.data?.message || "Failed to delete user.", "error");
    } finally {
      setDeleting(false);
    }
  };

  const showNotification = (message, severity = "success") => {
    setSnackbar({ open: true, message, severity });
  };

  const handleSnackbarClose = () => {
    setSnackbar((prev) => ({ ...prev, open: false }));
  };

  const getAvatarUrl = (fileName) => {
    if (!fileName) return "";
    return `${API_BASE_URL}/uploads/profiles/${fileName}`;
  };

  const getInitials = (name) => {
    if (!name || typeof name !== "string") return "U";
    const parts = name.trim().split(" ");
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  };

  const formatDate = (value) =>
    value
      ? new Date(value).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "N/A";

  const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : "N/A");

  const handleResetFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setRoleFilter("");
    setStatusFilter("");
    setSortBy("newest");
    setPage(0);
  };

  const handleOpenAddModal = () => {
    if (features && features.max_users > 0 && totalCount >= features.max_users) {
      showNotification(
        `Your plan allows maximum ${features.max_users} users. Please upgrade to add more.`,
        "warning"
      );
      return;
    }
    setUserForm({
      full_name: "",
      username: "",
      email: "",
      phone: "",
      password: "",
      confirm_password: "",
      role_id: ROLE_SALES,
      manager_id: "",
      profile_image: null,
    });
    setFormErrors({});
    setSelectedUserId(null);
    setModalMode("add");
    setShowPassword(false);
    setUserModalOpen(true);
  };

  const handleOpenEditModal = async (userObj) => {
    setSelectedUserId(userObj.id);
    setModalMode("edit");
    setFormErrors({});
    setShowPassword(false);
    setUserModalOpen(true);
    setModalLoading(true);

    try {
      const res = await getUserById(userObj.id);
      const data = res?.data?.data;
      setUserForm({
        full_name: data?.full_name || "",
        username: data?.username || "",
        email: data?.email || "",
        phone: data?.phone || "",
        password: "",
        confirm_password: "",
        role_id: Number(data?.role_id) || ROLE_SALES,
        manager_id: data?.manager_id || "",
        profile_image: data?.profile_image || null,
      });
    } catch (e) {
      showNotification("Failed to load user details.", "error");
      setUserModalOpen(false);
    } finally {
      setModalLoading(false);
    }
  };

  const handleOpenViewModal = user => navigate(`/users/${user.id}`);

  const handleFormChange = (field, value) => {
    setUserForm((prev) => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const validateForm = () => {
    const errors = {};
    if (!userForm.full_name.trim()) errors.full_name = "Full Name is required";
    if (!userForm.username.trim()) errors.username = "Username is required";

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!userForm.email.trim()) {
      errors.email = "Email address is required";
    } else if (!emailRegex.test(userForm.email)) {
      errors.email = "Enter a valid email address";
    }

    if (!userForm.phone.trim()) errors.phone = "Phone number is required";

    if (modalMode === "add") {
      const strongPasswordRegex =
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#^()_+\-=\[\]{}|;:'",.<>\/]).{8,}$/;
      if (!userForm.password) {
        errors.password = "Password is required";
      } else if (!strongPasswordRegex.test(userForm.password)) {
        errors.password = "8+ chars, upper, lower, number & special character";
      }

      if (userForm.password !== userForm.confirm_password) {
        errors.confirm_password = "Passwords do not match";
      }
    }

    if (Number(userForm.role_id) === ROLE_SALES && !userForm.manager_id) {
      errors.manager_id = "Assigning a Manager is mandatory for Sales Users";
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const pageSize = usersList.length;
  const pctOfPage = (n) => (pageSize > 0 ? Math.round((n / pageSize) * 100) : 0);

  const statCards = useMemo(
    () => [
      {
        key: "totalUsers",
        label: "TOTAL USERS",
        value: stats.totalUsers,
        caption: "Across all pages",
        icon: <PeopleAltOutlinedIcon sx={{ fontSize: 16 }} />,
        color: COLORS.primary,
        soft: COLORS.primarySoft,
      },
      {
        key: "active",
        label: "ACTIVE USERS",
        value: stats.activeOnPage,
        caption: `${pctOfPage(stats.activeOnPage)}% of this page`,
        icon: <CheckCircleOutlineOutlinedIcon sx={{ fontSize: 16 }} />,
        color: COLORS.success,
        soft: COLORS.successSoft,
      },
      {
        key: "inactive",
        label: "INACTIVE USERS",
        value: stats.inactiveOnPage,
        caption: `${pctOfPage(stats.inactiveOnPage)}% of this page`,
        icon: <PersonOffOutlinedIcon sx={{ fontSize: 16 }} />,
        color: COLORS.danger,
        soft: COLORS.dangerSoft,
      },
      {
        key: "roles",
        label: "ROLES SHOWN",
        value: stats.uniqueRoleNames.length,
        caption: stats.uniqueRoleNames.length ? stats.uniqueRoleNames.join(" · ") : "No roles on this page",
        icon: <ShieldOutlinedIcon sx={{ fontSize: 16 }} />,
        color: COLORS.warning,
        soft: COLORS.warningSoft,
      },
    ],
    [stats, pageSize]
  );

  const hasActiveFilters = Boolean(search || roleFilter || statusFilter || sortBy !== "newest");

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, bgcolor: '#F7F9FC', minHeight: '100vh', color: '#111827', '& .MuiButton-root': { borderRadius: '10px' } }}>
      <Box sx={{ maxWidth: 1500, mx: 'auto' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} sx={{ mb: 3, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 2 }}>
          <Box><Typography sx={{ fontSize: 11, color: '#64748B', fontWeight: 700, letterSpacing: 1, mb: .75 }}>PEOPLE & ACCESS</Typography><Typography variant="h4" sx={{ fontSize: 28, fontWeight: 800 }}>Users</Typography><Typography sx={{ mt: 1, color: '#64748B', fontSize: 14 }}>Manage your team, reporting lines and account access.</Typography></Box>
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenAddModal} sx={{ px: 2.5, py: 1.25 }}>Create user</Button>
        </Stack>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3,1fr)' }, gap: 2, mb: 3 }}>
          {[['Total users', stats.totalUsers, PeopleAltOutlinedIcon, '#EFF6FF', '#2563EB'], ['Active on this page', stats.activeOnPage, CheckCircleOutlineOutlinedIcon, '#ECFDF5', '#059669'], ['Roles on this page', stats.uniqueRoleNames.length, ShieldOutlinedIcon, '#FFF7E6', '#B45309']].map(([label,value,Icon,bg,color]) => <Paper key={label} variant="outlined" sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 1.5, borderColor: '#E5EAF1', borderRadius: '12px' }}><Box sx={{ p: 1.2, bgcolor: bg, color, display: 'flex', borderRadius: '10px' }}><Icon /></Box><Box><Typography sx={{ color: '#64748B', fontSize: 12 }}>{label}</Typography><Typography sx={{ fontSize: 24, fontWeight: 800 }}>{loading ? '?' : value}</Typography></Box></Paper>)}
        </Box>
        <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, borderRadius: '22px', borderColor: '#E5EAF1', boxShadow: '0 6px 24px #0F172A03' }}>
          <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" sx={{ mb: 2.5, justifyContent: 'space-between', gap: 2 }}><Box><Typography sx={{ fontSize: 18, fontWeight: 800 }}>User directory</Typography><Typography sx={{ fontSize: 12, color: '#64748B', mt: .5 }}>Team identities and access, in one place.</Typography></Box><TextField size="small" label="Search users" placeholder="Name, email or phone?" value={search} onChange={e => setSearch(e.target.value)} sx={{ width: { xs: '100%', md: 300 } }} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon sx={{ fontSize: 19 }} /></InputAdornment> }} /></Stack>
          <Stack direction="row" useFlexGap sx={{ mb: 2.5, flexWrap: 'wrap', gap: 1 }}>
            <TextField select size="small" label="Role" value={roleFilter} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }} onChange={e => { setRoleFilter(e.target.value); setPage(0); }} sx={{ minWidth: 170 }}><MenuItem value="">All roles</MenuItem>{availableRoles.map(role => <MenuItem key={role.id} value={role.id}>{role.role_name}</MenuItem>)}</TextField>
            <TextField select size="small" label="Status" value={statusFilter} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }} onChange={e => { setStatusFilter(e.target.value); setPage(0); }} sx={{ minWidth: 140 }}><MenuItem value="">All statuses</MenuItem><MenuItem value="Active">Active</MenuItem><MenuItem value="Inactive">Inactive</MenuItem></TextField>
            <TextField select size="small" label="Sort" value={sortBy} onChange={e => setSortBy(e.target.value)} sx={{ minWidth: 150 }}><MenuItem value="newest">Newest first</MenuItem><MenuItem value="oldest">Oldest first</MenuItem><MenuItem value="name_asc">Name A?Z</MenuItem><MenuItem value="name_desc">Name Z?A</MenuItem></TextField>
            <Button variant="outlined" onClick={handleRefresh} disabled={loading} startIcon={<RefreshRoundedIcon />} sx={{ color: '#475569', borderColor: '#CBD5E1', bgcolor: '#F8FAFC', '&:hover': { bgcolor: '#F1F5F9', borderColor: '#94A3B8' } }}>Refresh</Button><Button variant="outlined" startIcon={<TableChartOutlinedIcon />} onClick={() => exportUsersToExcel(processedUsers)} disabled={!processedUsers.length} sx={{ color: '#15803D', borderColor: '#86EFAC', bgcolor: '#F0FDF4', '&:hover': { bgcolor: '#DCFCE7', borderColor: '#22C55E' } }}>Excel</Button><Button variant="outlined" startIcon={<PictureAsPdfOutlinedIcon />} onClick={() => exportUsersToPdf(processedUsers, companySettings)} disabled={!processedUsers.length} sx={{ color: '#DC2626', borderColor: '#FCA5A5', bgcolor: '#FEF2F2', '&:hover': { bgcolor: '#FEE2E2', borderColor: '#EF4444' } }}>PDF report</Button>{hasActiveFilters && <Button variant="outlined" onClick={handleResetFilters}>Reset filters</Button>}
          </Stack>
          <TableContainer><Table sx={{ minWidth: 780, '& th': { bgcolor: '#F8FAFC', color: '#64748B', fontSize: 11, fontWeight: 700, letterSpacing: .5, py: 1.75 }, '& td': { borderColor: '#EDF0F5', py: 2.25 }, '& tbody tr:nth-of-type(even)': { bgcolor: '#FBFCFE' } }}>
            <TableHead><TableRow>{['USER', 'CONTACT', 'ROLE & REPORTING', 'STATUS', ''].map(label => <TableCell key={label}>{label}</TableCell>)}</TableRow></TableHead>
            <TableBody>{loading ? <TableRow><TableCell colSpan={5} align="center"><CircularProgress size={24} /></TableCell></TableRow> : !processedUsers.length ? <TableRow><TableCell colSpan={5} align="center"><Typography sx={{ py: 4 }}>No users found. Try changing your search or filters.</Typography></TableCell></TableRow> : processedUsers.map(row => <TableRow key={row.id} hover>
              <TableCell><Stack direction="row" sx={{ alignItems: 'center', gap: 1.5 }}><Avatar src={getAvatarUrl(row.profile_image)} sx={{ width: 38, height: 38, bgcolor: COLORS.primarySoft, color: COLORS.primary, fontSize: 14, fontWeight: 700 }}>{getInitials(row.full_name)}</Avatar><Box><Typography sx={{ fontSize: 14, fontWeight: 700 }}>{row.full_name}</Typography><Typography sx={{ mt: .5, fontSize: 12, color: '#64748B' }}>@{row.username}</Typography></Box></Stack></TableCell>
              <TableCell><Typography sx={{ fontSize: 13 }}>{row.email}</Typography><Typography sx={{ fontSize: 12, color: '#64748B', mt: .5 }}>{row.phone || 'No phone added'}</Typography></TableCell>
              <TableCell><Typography sx={{ fontSize: 13, fontWeight: 600 }}>{row.role_name || 'No role assigned'}</Typography><Typography sx={{ fontSize: 12, color: '#64748B', mt: .5 }}>{row.manager_name ? `Reports to ${row.manager_name}` : 'No reporting manager'}</Typography></TableCell>
              <TableCell><Chip size="small" label={row.status} sx={{ borderRadius: '6px', bgcolor: row.status === STATUS_ACTIVE ? '#DCFCE7' : '#FEE2E2', color: row.status === STATUS_ACTIVE ? '#166534' : '#991B1B', fontSize: 12 }} /></TableCell>
              <TableCell align="right"><Button variant="outlined" size="small" onClick={() => handleOpenViewModal(row)} endIcon={<NavigateNextRoundedIcon />}>View</Button></TableCell>
            </TableRow>)}</TableBody>
          </Table></TableContainer>
          <TablePagination component="div" count={totalCount} page={page} rowsPerPage={rowsPerPage} rowsPerPageOptions={[12,24,48]} onPageChange={(_,value) => setPage(value)} onRowsPerPageChange={e => { setRowsPerPage(Number(e.target.value)); setPage(0); }} sx={{ mt: 1, bgcolor: '#F8FAFC', borderRadius: '10px', '& .MuiTablePagination-toolbar': { flexWrap: 'wrap' } }} />
        </Paper>
      </Box>

      {/* ================= ADD / EDIT USER POPUP MODAL (DIALOG) ================= */}
      <Dialog open={userModalOpen} onClose={() => !formSubmitting && setUserModalOpen(false)} maxWidth={false} fullWidth aria-labelledby="user-form-title" slotProps={{ paper: { sx: { width: 760, maxWidth: 'calc(100vw - 32px)', maxHeight: 'calc(100dvh - 32px)', m: 2, borderRadius: '20px', overflow: 'hidden' } } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: { xs: 2, sm: 3 }, py: 2.5, borderBottom: '1px solid #E5EAF1', flexShrink: 0 }}>
          <Box sx={{ width: 44, height: 44, display: 'grid', placeItems: 'center', borderRadius: '12px', bgcolor: COLORS.primarySoft, color: COLORS.primary, flexShrink: 0 }}><PersonAddAlt1OutlinedIcon /></Box>
          <Box sx={{ flex: 1 }}><Typography id="user-form-title" sx={{ fontSize: 20, fontWeight: 800, color: '#111827' }}>{modalMode === 'add' ? 'Create user account' : 'Edit user account'}</Typography><Typography sx={{ fontSize: 12, color: '#64748B', mt: .5 }}>Set up identity, role and secure account access.</Typography></Box>
          <IconButton aria-label="Close user form" disabled={formSubmitting} onClick={() => setUserModalOpen(false)} sx={{ border: '1px solid #E2E8F0', bgcolor: '#F8FAFC', borderRadius: '10px' }}><CloseIcon sx={{ fontSize: 20 }} /></IconButton>
        </Box>
        {modalLoading ? <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress size={28} /></Box> : <DialogContent sx={{ bgcolor: '#F8FAFC', overflowY: 'auto', ...customScrollbarSx, '& .MuiOutlinedInput-root': { bgcolor: '#fff', borderRadius: '10px', minHeight: 44 }, '& .MuiInputBase-input': { fontSize: 13 }, '& .MuiInputLabel-root': { fontSize: 13 } }}>
          <Stack spacing={2.5}>
            <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: '14px', borderColor: '#E5EAF1' }}>
              <Typography sx={{ fontSize: 14, fontWeight: 800, mb: .5 }}>Basic information</Typography><Typography sx={{ fontSize: 12, color: '#64748B', mb: 2.5 }}>Contact details and a unique username for this team member.</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2.5 }}>
                {[['Full name','full_name','e.g. Rahul Sharma'],['Username','username','e.g. rahul_sharma'],['Email address','email','name@company.com'],['Phone number','phone','e.g. 9876543210']].map(([label,key,placeholder]) => <TextField key={key} required fullWidth size="small" label={label} placeholder={placeholder} type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'} autoComplete={key === 'username' ? 'off' : key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'name'} value={userForm[key]} onChange={e => handleFormChange(key,e.target.value)} error={Boolean(formErrors[key])} helperText={formErrors[key]} />)}
              </Box>
            </Paper>
            <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: '14px', borderColor: '#E5EAF1' }}>
              <Typography sx={{ fontSize: 14, fontWeight: 800, mb: .5 }}>Role & reporting</Typography><Typography sx={{ fontSize: 12, color: '#64748B', mb: 2.5 }}>Choose the user's role and reporting manager.</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: Number(userForm.role_id) === ROLE_SALES ? '1fr 1fr' : '1fr' }, gap: 2.5 }}>
                <TextField select required fullWidth size="small" label="Assign role" value={userForm.role_id} onChange={e => handleFormChange('role_id',e.target.value)} error={Boolean(formErrors.role_id)} helperText={formErrors.role_id}>
                  {(availableRoles.length ? availableRoles : [{ id: ROLE_SUPER_ADMIN, role_name: 'Super Admin' }, ...(can('has_manager_role') ? [{ id: ROLE_MANAGER, role_name: 'Manager' }] : []), { id: ROLE_SALES, role_name: 'Sales Representative' }, { id: ROLE_SITE_ENGINEER, role_name: 'Site Engineer' }]).map(role => <MenuItem key={role.id} value={role.id}>{role.role_name}</MenuItem>)}
                </TextField>
                {Number(userForm.role_id) === ROLE_SALES && <TextField select required fullWidth size="small" label="Reporting manager" value={userForm.manager_id} onChange={e => handleFormChange('manager_id',e.target.value)} error={Boolean(formErrors.manager_id)} helperText={formErrors.manager_id} slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}><MenuItem value="" disabled>Select a manager</MenuItem>{managersList.map(manager => <MenuItem key={manager.id} value={manager.id}>{manager.full_name}</MenuItem>)}</TextField>}
              </Box>
            </Paper>
            {modalMode === 'add' && <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: '14px', borderColor: '#E5EAF1' }}>
              <Typography sx={{ fontSize: 14, fontWeight: 800, mb: .5 }}>Security credentials</Typography><Typography sx={{ fontSize: 12, color: '#64748B', mb: 2.5 }}>Use at least 8 characters, including an uppercase letter and a special character.</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2.5 }}>
                <TextField required fullWidth size="small" label="Password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={userForm.password} onChange={e => handleFormChange('password',e.target.value)} error={Boolean(formErrors.password)} helperText={formErrors.password} slotProps={{ input: { endAdornment: <InputAdornment position="end"><IconButton aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)} size="small">{showPassword ? <VisibilityOff sx={{ fontSize: 18 }} /> : <Visibility sx={{ fontSize: 18 }} />}</IconButton></InputAdornment> } }} />
                <TextField required fullWidth size="small" label="Confirm password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={userForm.confirm_password} onChange={e => handleFormChange('confirm_password',e.target.value)} error={Boolean(formErrors.confirm_password)} helperText={formErrors.confirm_password} />
              </Box>
            </Paper>}
          </Stack>
        </DialogContent>}
        <DialogActions sx={{ px: { xs: 2, sm: 3 }, py: 2, bgcolor: '#fff', flexShrink: 0, justifyContent: { xs: 'flex-end', sm: 'space-between' }, gap: 1.5 }}><Typography sx={{ display: { xs: 'none', sm: 'block' }, fontSize: 11, color: '#64748B', mr: 'auto' }}>Fields marked * are required</Typography><Button variant="outlined" disabled={formSubmitting} onClick={() => setUserModalOpen(false)} sx={{ color: '#475569', borderColor: '#CBD5E1' }}>Cancel</Button><Button variant="contained" disabled={formSubmitting || modalLoading} onClick={handleSaveUser} startIcon={formSubmitting ? <CircularProgress size={16} color="inherit" /> : <PersonAddAlt1OutlinedIcon />}>{formSubmitting ? 'Saving...' : modalMode === 'add' ? 'Create user' : 'Save changes'}</Button></DialogActions>
      </Dialog>

      {/* ================= VIEW DETAILS MODAL (DIALOG) ================= */}
      <Dialog
        open={viewModalOpen}
        onClose={() => setViewModalOpen(false)}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: { borderRadius: "14px", p: 0, overflow: "hidden" },
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            px: 2.5,
            py: 1.8,
            backgroundColor: COLORS.primary,
            color: "#FFFFFF",
          }}
        >
          <Typography sx={{ fontWeight: 800, fontSize: "0.95rem" }}>User Account Profile</Typography>
          <IconButton size="small" onClick={() => setViewModalOpen(false)} sx={{ color: "#FFFFFF", opacity: 0.8, "&:hover": { opacity: 1 } }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>

        {modalLoading ? (
          <Box sx={{ p: 4, textAlign: "center" }}>
            <CircularProgress size={30} sx={{ color: COLORS.primary }} />
          </Box>
        ) : viewDetails ? (
          <DialogContent sx={{ p: 2.5, maxHeight: "75vh", overflowY: "auto", ...customScrollbarSx }}>
            <Box sx={{ textAlign: "center", mb: 2.5 }}>
              <Avatar
                src={getAvatarUrl(viewDetails.profile_image)}
                sx={{
                  width: 60,
                  height: 60,
                  mx: "auto",
                  mb: 1,
                  fontSize: "1.1rem",
                  fontWeight: 800,
                  backgroundColor: COLORS.primaryDark,
                  color: "#FFFFFF",
                  border: `2px solid ${COLORS.border}`,
                }}
              >
                {getInitials(viewDetails.full_name)}
              </Avatar>
              <Typography sx={{ fontWeight: 800, fontSize: "1rem", color: "#111827" }}>
                {viewDetails.full_name}
              </Typography>
              <Typography sx={{ fontSize: "0.75rem", color: "#111827" }}>
                @{viewDetails.username}
              </Typography>
              {viewDetails.role_name && (
                <Chip
                  label={viewDetails.role_name}
                  size="small"
                  sx={{
                    mt: 0.8,
                    backgroundColor: getRoleChipByName(viewDetails.role_name).bg,
                    color: getRoleChipByName(viewDetails.role_name).color,
                    fontWeight: 800,
                    fontSize: "0.68rem",
                    height: 22,
                  }}
                />
              )}
            </Box>

            <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
              {[
                { icon: <MailOutlineRoundedIcon sx={{ fontSize: "0.85rem" }} />, label: "Email", value: viewDetails.email },
                { icon: <CallOutlinedIcon sx={{ fontSize: "0.85rem" }} />, label: "Phone", value: viewDetails.phone || "N/A" },
                { icon: <BadgeIcon sx={{ fontSize: "0.85rem" }} />, label: "Username", value: viewDetails.username },
                { icon: <ShieldOutlinedIcon sx={{ fontSize: "0.85rem" }} />, label: "Role", value: viewDetails.role_name || "N/A" },
                { icon: <GroupsOutlinedIcon sx={{ fontSize: "0.85rem" }} />, label: "Manager", value: viewDetails.manager_name || "None assigned" },
                { icon: <EventOutlinedIcon sx={{ fontSize: "0.85rem" }} />, label: "Created", value: formatDateTime(viewDetails.created_at) },
              ].map((item) => (
                <Box
                  key={item.label}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1.2,
                    p: 1,
                    borderRadius: "8px",
                    backgroundColor: "#F8FAFC",
                    border: `1px solid ${COLORS.border}`,
                  }}
                >
                  <Avatar sx={{ width: 30, height: 30, borderRadius: "6px", bgcolor: COLORS.primarySoft, color: COLORS.primary }}>
                    {item.icon}
                  </Avatar>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontSize: "0.62rem", fontWeight: 700, color: "#111827", textTransform: "uppercase" }}>
                      {item.label}
                    </Typography>
                    <Typography sx={{ fontSize: "0.78rem", fontWeight: 600, color: "#111827", wordBreak: "break-word" }}>
                      {item.value}
                    </Typography>
                  </Box>
                </Box>
              ))}
            </Box>
          </DialogContent>
        ) : null}

        <DialogActions sx={{ p: 2, borderTop: `1px solid ${COLORS.border}`, justifyContent: "flex-end" }}>
          <Button variant="outlined" onClick={() => setViewModalOpen(false)} sx={outlinedButtonSx}>
            Close
          </Button>
        </DialogActions>
      </Dialog>

      {/* ================= DELETE CONFIRMATION DIALOG ================= */}
      <Dialog
        open={deleteDialogOpen}
        onClose={() => {
          if (!deleting) {
            setDeleteDialogOpen(false);
            setUserToDelete(null);
          }
        }}
        PaperProps={{
          sx: {
            borderRadius: "12px",
            p: 1,
            maxWidth: 380,
            width: "100%",
          },
        }}
      >
        <Box sx={{ p: 1.5, textAlign: "center" }}>
          <Box
            sx={{
              width: 52,
              height: 52,
              borderRadius: "12px",
              backgroundColor: COLORS.dangerSoft,
              color: COLORS.danger,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              mx: "auto",
              mb: 1.5,
            }}
          >
            <WarningAmberOutlinedIcon sx={{ fontSize: "1.8rem" }} />
          </Box>
          <DialogTitle sx={{ fontWeight: 800, fontSize: "1.05rem", color: COLORS.textPrimary, p: 0, mb: 0.5 }}>
            Delete User Account?
          </DialogTitle>
          <DialogContent sx={{ p: 0 }}>
            <DialogContentText sx={{ fontSize: "0.8rem", color: COLORS.textSecondary }}>
              Are you sure you want to delete{" "}
              <Box component="span" sx={{ fontWeight: 700, color: COLORS.textPrimary }}>
                {userToDelete?.full_name}
              </Box>
              ? This user will lose access to Solar CRM immediately.
            </DialogContentText>
          </DialogContent>
          <DialogActions sx={{ p: 0, mt: 2, gap: 1, justifyContent: "center" }}>
            <Button
              variant="outlined"
              onClick={() => {
                setDeleteDialogOpen(false);
                setUserToDelete(null);
              }}
              disabled={deleting}
              sx={outlinedButtonSx}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              onClick={handleConfirmDelete}
              disabled={deleting}
              startIcon={deleting ? <CircularProgress size={14} color="inherit" /> : <DeleteOutlineOutlinedIcon sx={{ fontSize: 16 }} />}
              sx={{
                ...primaryButtonSx,
                backgroundColor: COLORS.danger,
                "&:hover": {
                  backgroundColor: "#B91C1C",
                },
              }}
            >
              {deleting ? "Deleting..." : "Yes, Delete"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* ================= TOAST / SNACKBAR ================= */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={3500}
        onClose={handleSnackbarClose}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          onClose={handleSnackbarClose}
          severity={snackbar.severity}
          variant="filled"
          sx={{
            width: "100%",
            fontWeight: 600,
            fontSize: "0.8rem",
            borderRadius: "8px",
          }}
          iconMapping={{
            success: <CheckCircleOutlineOutlinedIcon sx={{ fontSize: "1.1rem" }} />,
            error: <ErrorOutlineOutlinedIcon sx={{ fontSize: "1.1rem" }} />,
            warning: <WarningAmberOutlinedIcon sx={{ fontSize: "1.1rem" }} />,
            info: <InfoOutlinedIcon sx={{ fontSize: "1.1rem" }} />,
          }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default Users;
import {useLocation as useSearchLocation} from 'react-router-dom';
