import LeadWorkspaceToolbar from './LeadWorkspaceToolbar';
import LeadFollowupDialog from './LeadFollowupDialog';
import {brandPrintHtml,loadCompanyBranding,companyLogoData} from '../../utils/companyDocumentBranding';
import LeadActivityPanel from './LeadActivityPanel';
import { uiColors } from '../../theme/tokens';
import ActivityEventDetails from './ActivityEventDetails';

import LeadLifecycleTools from './LeadLifecycleTools';

import LeadSummaryViews from './LeadSummaryViews';

import LeadConceptCard from './LeadConceptCard';

import LeadActionsMenu from './LeadActionsMenu';

import LeadActivitySummary from './LeadActivitySummary';

import RelatedActivityRecord from './RelatedActivityRecord';

import DuplicateLinks from '../../components/DuplicateLinks';

import DuplicateReport from '../../components/DuplicateReport';

import DuplicateGuard, { normalizeMobile } from '../../components/DuplicateGuard';

import { LEAD_STATUSES } from '../../utils/leadStages';

import useWorkspaceNavigate from '../../hooks/useWorkspaceNavigate';

import LeadActionDialog from '../../components/LeadActionDialog';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';

import { useLocation, useNavigate } from 'react-router-dom';

import usePlanFeatures from '../../hooks/usePlanFeatures';

import * as XLSX from 'xlsx';

import {

  Alert as MuiAlert,

  Avatar,

  Box,

  Button,

  Card,

  CardContent,

  Chip,

  CircularProgress,

  Dialog,

  DialogActions,

  DialogContent,

  DialogTitle,

  Divider,

  Grid,

  IconButton,

  InputAdornment,

  Menu,

  MenuItem,

  Paper,

  Select,

  Skeleton,

  Snackbar,

  Stack,

  Table,

  TableBody,

  TableCell,

  TableContainer,

  TableHead,

  TablePagination,

  TableRow,

  TextField,

  Tooltip,

  Typography,

  Breadcrumbs,

  Slide,

  Slider,

  ToggleButton,

  ToggleButtonGroup,

  Radio,

  RadioGroup,

  FormControlLabel,

  FormControl,

  FormLabel,

  FormHelperText,

  Checkbox,

} from '@mui/material';



import {

  Add as AddIcon,

  Search as SearchIcon,

  Refresh as RefreshIcon,

  Edit as EditIcon,

  Delete as DeleteIcon,

  AssignmentInd as AssignIcon,

  Event as FollowupIcon,

  Visibility as ViewIcon,

  Call as CallIcon,

  WhatsApp as WhatsAppIcon,

  Close as CloseIcon,

  Inbox as InboxIcon,

  HomeWork as SiteVisitIcon,

  MoreVert as MoreVertIcon,

  HomeOutlined as HomeOutlinedIcon,

  NavigateNextRounded as NavigateNextRoundedIcon,

  FilterListOff as FilterListOffIcon,

  Phone as PhoneIcon,

  Email as EmailIcon,

  LocationOn as LocationIcon,

  CalendarToday as CalendarIcon,

  Person as PersonIcon,

  SolarPower as SolarIcon,

  Notes as NotesIcon,

  Timeline as TimelineIcon,

  Download as DownloadIcon,

  Description as DescriptionIcon,

  GridViewOutlined as GridViewOutlinedIcon,

  ViewListOutlined as ViewListOutlinedIcon,

  TableChartOutlined as TableChartOutlinedIcon,

  SortRounded as SortRoundedIcon,

  UploadFile as UploadFileIcon,

  PictureAsPdf as PictureAsPdfIcon,

  History as HistoryIcon,

  Send as SendIcon,

  AutoAwesome as AutoAwesomeIcon,

} from '@mui/icons-material';



import { State, City } from '../../utils/indiaLocations';



import {

  getLeads,

  getLeadById,

  createLead,

  updateLead,

  assignLead,

  addFollowup,

  getFollowups,

  getActivityLogs,

  deleteLead,

  bulkDeleteLeads,

  downloadQuotationPDF,

} from '../../services/leadService';



import { getUsers } from '../../services/userServices';

import { getSettings } from '../../services/settingsService';

import ImportLeadsDialog from '../../components/ImportLeadsDialog';

import { useAuth } from '../../context/AuthContext';

import WhatsAppDrawer from '../../components/WhatsAppDrawer';

import AICopilotModal from '../../components/AICopilotModal';

import ScheduleSurveyModal from '../../components/ScheduleSurveyModal';

import { getSurveyByLead } from '../../services/surveyService';

import { getLeadSources, getPipelineStatuses } from '../../services/leadConfigService';

import BulkDeleteBar from '../../components/BulkDeleteBar';

import CreateQuotationModal from '../Quotations/CreateQuotationModal';

import api from '../../api/axios';



/* ============================================================

   DESIGN TOKENS

   ============================================================ */

const API_BASE_URL =

  import.meta.env.VITE_API_BASE_URL?.replace('/api', '') || 'http://localhost:5000';



const COLORS = {

  primary: uiColors.primary,

  primaryDark: uiColors.primaryDark,

  primarySoft: '#E6F0FA',

  secondary: '#F59E0B',

  secondaryDark: '#D97706',

  secondarySoft: '#FEF3C7',

  bg: '#F8FAFC',

  card: '#FFFFFF',

  border: '#E2E8F0',

  borderStrong: '#CBD5E1',

  textPrimary: "#111827",

  textSecondary: '#64748B',

  textMuted: '#94A3B8',

  success: '#16A34A',

  successSoft: '#DCFCE7',

  warning: '#D97706',

  warningSoft: '#FEF3C7',

  danger: '#DC2626',

  dangerSoft: '#FEE2E2',

  purple: '#7C3AED',

  purpleSoft: '#EDE9FE',

};



const STATUS_OPTIONS = LEAD_STATUSES;



const PRIORITY_OPTIONS = ['Low', 'Medium', 'High'];

const LEAD_SOURCE_OPTIONS = [

  'Website',

  'Call',

  'WhatsApp',

  'Reference',

  'Facebook',

  'Google',

  'Cold Call',

  'Direct',

  'Other',

];

const SOLAR_REQUIREMENT_OPTIONS = ['Residential', 'Commercial'];



const INITIAL_FORM_STATE = {

  customer_name: '',

  mobile_number: '',

  alternate_number: '',

  email: '',

  address: '',

  city: '',

  state: '',

  pincode: '',

  solar_requirement: 'Residential',

  interest_status: 'Pending',

  required_kw: '',

  remark: '',

  lead_source: 'Website',

  priority: 'Medium',

  status: 'New Lead',

  assigned_to: '',

  next_follow_up_date: '',

  next_action: '',

  next_follow_up_time: '',

  site_visit_date: '',

  quotation_amount: '',

  dob: '',

  anniversary_date: '',

  custom_fields: {},

};



const INITIAL_FILTERS = {

  alert_filter: '',

  next_step_type: '',

  search: '',

  status: '',

  priority: '',

  lead_source: '',

  assigned_to: '',

  solar_requirement: '',

  capacity_range: '',

  interest_status: '',

  date_from: '',

  date_to: '',

};



const SlideTransition = React.forwardRef((props, ref) => (

  <Slide ref={ref} {...props} direction="up" />

));



const customScrollbarSx = {

  '&::-webkit-scrollbar': {

    width: '6px',

    height: '6px',

  },

  '&::-webkit-scrollbar-track': {

    backgroundColor: '#F1F5F9',

    borderRadius: '4px',

  },

  '&::-webkit-scrollbar-thumb': {

    backgroundColor: '#94A3B8',

    borderRadius: '4px',

  },

  '&::-webkit-scrollbar-thumb:hover': {

    backgroundColor: COLORS.primary,

  },

};



const cardSx = {

  borderRadius: '12px',

  border: `1px solid ${COLORS.border}`,

  backgroundColor: COLORS.card,

  boxShadow: 'none',

};



const primaryButtonSx = {

  height: 36,

  borderRadius: '6px',

  textTransform: 'none',

  fontWeight: 700,

  fontSize: '0.78rem',

  px: 2,

  backgroundColor: COLORS.primary,

  whiteSpace: 'nowrap',

  fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",

  '&:hover': {

    backgroundColor: COLORS.primaryDark,

  },

};



const outlinedButtonSx = {

  height: 36,

  borderRadius: '6px',

  textTransform: 'none',

  fontWeight: 700,

  fontSize: '0.78rem',

  px: 1.8,

  borderColor: COLORS.border,

  backgroundColor: COLORS.card,

  color: COLORS.textPrimary,

  whiteSpace: 'nowrap',

  fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",

  '&:hover': { borderColor: COLORS.primary, backgroundColor: '#F8FAFC' },

};



const iconSquareBtnSx = {

  width: 36,

  height: 36,

  borderRadius: '6px',

  border: `1px solid ${COLORS.border}`,

  color: COLORS.primary,

  backgroundColor: COLORS.card,

  '&:hover': { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },

};



const controlSx = {

  fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",

  '& .MuiOutlinedInput-root': {

    borderRadius: '6px',

    backgroundColor: '#FAFBFC',

    fontSize: '0.78rem',

    color: COLORS.textPrimary,

    height: 36,

    '& fieldset': { borderColor: COLORS.border },

    '&:hover fieldset': { borderColor: COLORS.borderStrong },

    '&.Mui-focused fieldset': { borderColor: COLORS.primary, borderWidth: '1.5px' },

  },

  '& .MuiSelect-select': {

    display: 'flex',

    alignItems: 'center',

    fontSize: '0.78rem',

  },

};



const dateControlSx = {

  ...controlSx,

  '& .MuiOutlinedInput-root': {

    ...controlSx['& .MuiOutlinedInput-root'],

    "& input[type='date']": {

      fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",

      fontSize: '0.78rem',

      colorScheme: 'light',

    },

  },

};



const FieldLabel = ({ children }) => (

  <Typography

    sx={{

      fontSize: '0.68rem',

      fontWeight: 800,

      color: "#111827",

      textTransform: 'uppercase',

      letterSpacing: '0.04em',

      mb: 0.5,

      fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",

    }}

  >

    {children}

  </Typography>

);



/* ============================================================

   HELPERS

   ============================================================ */

const formatDate = (value) => {

  if (!value) return '-';

  const d = new Date(value);

  if (Number.isNaN(d.getTime())) return '-';

  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

};



const formatTime = (value) => {

  if (!value) return '-';

  const d = new Date(value);

  if (Number.isNaN(d.getTime())) return '-';

  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata', hour12: true });

};



const formatDateTime = (value) => {

  if (!value) return '-';

  const d = new Date(value);

  if (Number.isNaN(d.getTime())) return '-';

  return `${d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })}, ${d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata', hour12: true })}`;

};



const getInitials = (name = '') =>

  name

    .split(' ')

    .filter(Boolean)

    .slice(0, 2)

    .map((part) => part[0]?.toUpperCase())

    .join('') || 'L';



const STATUS_STYLES = {

  Qualified: { color: '#047857', bg: '#D1FAE5' },

  'Site Survey Done': { color: '#0369A1', bg: '#E0F2FE' },

  'On Hold': { color: '#B45309', bg: '#FEF3C7' },

  Invalid: { color: '#64748B', bg: '#F1F5F9' },

  'New Lead': { color: '#0284C7', bg: '#E0F2FE' },

  Contacted: { color: '#D97706', bg: '#FEF3C7' },

  'Follow-up Pending': { color: COLORS.warning, bg: COLORS.warningSoft },

  'Site Survey Scheduled': { color: COLORS.purple, bg: COLORS.purpleSoft },

  'Quotation Sent': { color: '#9333EA', bg: '#F3E8FF' },

  Negotiation: { color: '#C026D3', bg: '#FCE7F3' },

  Won: { color: COLORS.success, bg: COLORS.successSoft },

  Lost: { color: COLORS.danger, bg: COLORS.dangerSoft },

  'Not Interested': { color: COLORS.textSecondary, bg: '#F1F5F9' },

};



const PRIORITY_STYLES = {

  High: { color: COLORS.danger, bg: COLORS.dangerSoft },

  Medium: { color: COLORS.warning, bg: COLORS.warningSoft },

  Low: { color: COLORS.success, bg: COLORS.successSoft },

};



const StatusChip = ({ status }) => {

  const style = STATUS_STYLES[status] || { color: COLORS.textMuted, bg: '#F1F2F4' };

  return (

    <Chip

      label={status || 'New Lead'}

      size="small"

      sx={{

        color: style.color,

        backgroundColor: style.bg,

        fontWeight: 700,

        fontSize: '0.68rem',

        height: 20,

        borderRadius: '4px',

      }}

    />

  );

};



const PriorityChip = ({ priority }) => {

  const style = PRIORITY_STYLES[priority] || { color: COLORS.textMuted, bg: '#F1F2F4' };

  return (

    <Chip

      label={priority || 'Medium'}

      size="small"

      variant="outlined"

      sx={{

        color: style.color,

        borderColor: `${style.color}40`,

        backgroundColor: style.bg,

        fontWeight: 700,

        fontSize: '0.65rem',

        height: 18,

        borderRadius: '4px',

      }}

    />

  );

};



const EmptyState = ({ onAdd }) => (

  <Box

    sx={{

      py: 6,

      px: 2,

      display: 'flex',

      flexDirection: 'column',

      alignItems: 'center',

      justifyContent: 'center',

    }}

  >

    <Box

      sx={{

        width: 64,

        height: 64,

        borderRadius: '50%',

        backgroundColor: '#F1F5F9',

        display: 'flex',

        alignItems: 'center',

        justifyContent: 'center',

        mb: 2,

        color: COLORS.textMuted,

      }}

    >

      <InboxIcon sx={{ fontSize: 32 }} />

    </Box>

    <Typography

      variant="h6"

      sx={{

        fontWeight: 700,

        color: "#111827",

        mb: 0.5,

        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",

      }}

    >

      No Leads Found

    </Typography>

    <Typography

      variant="body2"

      sx={{

        color: "#111827",

        maxWidth: 380,

        mb: 3,

        textAlign: 'center',

        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",

      }}

    >

      There are no leads matching your current search or filters. Try adjusting your filters or add

      a new customer lead.

    </Typography>

    {onAdd && (

      <Button

        variant="contained"

        onClick={onAdd}

        startIcon={<AddIcon />}

        sx={{

          backgroundColor: COLORS.primary,

          color: '#FFFFFF',

          fontWeight: 700,

          textTransform: 'none',

          borderRadius: '6px',

          px: 3,

          py: 1,

          fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",

          '&:hover': { backgroundColor: COLORS.primaryDark },

        }}

      >

        Add New Lead

      </Button>

    )}

  </Box>

);



const formatQuickRemark = (rawText) => {

  const now = new Date();

  const day = String(now.getDate()).padStart(2, '0');

  const month = String(now.getMonth() + 1).padStart(2, '0');

  const year = now.getFullYear();

  let hours = now.getHours();

  const minutes = String(now.getMinutes()).padStart(2, '0');

  const ampm = hours >= 12 ? 'PM' : 'AM';

  hours = hours % 12 || 12;

  const formattedHours = String(hours).padStart(2, '0');

  const timestampStr = `${day}-${month}-${year} ${formattedHours}:${minutes}${ampm}`;

  return `${timestampStr} --- "${rawText.trim()}"`;

};



const QuickRemarkInput = ({ lead, onSave }) => {

  const [text, setText] = useState('');

  const [saving, setSaving] = useState(false);



  const handleSave = async () => {

    if (!text.trim() || saving) return;

    setSaving(true);

    await onSave(lead, text.trim());

    setText('');

    setSaving(false);

  };



  const handleKeyDown = (e) => {

    if (e.key === 'Enter') {

      e.preventDefault();

      handleSave();

    }

  };



  return (

    <Box sx={{ mt: 0.5, width: '100%' }}>

      <TextField

        fullWidth

        size="small"

        placeholder="+ Add remark (Enter to save)..."

        value={text}

        onChange={(e) => setText(e.target.value)}

        onKeyDown={handleKeyDown}

        disabled={saving}

        InputProps={{

          endAdornment: (

            <InputAdornment position="end">

              {saving ? (

                <CircularProgress size={12} color="inherit" />

              ) : (

                <IconButton

                  size="small"

                  onClick={handleSave}

                  disabled={!text.trim()}

                  sx={{ p: 0.2, color: text.trim() ? COLORS.primary : COLORS.textMuted }}

                >

                  <SendIcon sx={{ fontSize: 13 }} />

                </IconButton>

              )}

            </InputAdornment>

          ),

        }}

        sx={{

          '& .MuiOutlinedInput-root': {

            borderRadius: '6px',

            backgroundColor: '#FAFBFC',

            fontSize: '0.72rem',

            height: 26,

            px: 1,

            '& fieldset': { borderColor: COLORS.border },

            '&:hover fieldset': { borderColor: COLORS.borderStrong },

            '&.Mui-focused fieldset': { borderColor: COLORS.primary },

          },

          '& input': { py: 0, fontSize: '0.72rem' },

        }}

      />

    </Box>

  );

};



// ======================================================

// PDF EXPORT HELPER (WITH LOGO & SETTINGS DETAILS)

// ======================================================

const exportLeadsToPdf = async (rows, companyData) => {

  if (!rows || !rows.length) return;



  const dateStr = new Date().toLocaleDateString('en-GB', {

    day: '2-digit',

    month: 'long',

    year: 'numeric',

  });



  const compName = companyData?.company_name || 'Solar CRM';

  const compEmail = companyData?.company_email || '';

  const compPhone = companyData?.company_phone || '';

  const compWebsite = companyData?.website || '';

  const compAddressParts = [

    companyData?.address,

    companyData?.city,

    companyData?.state,

    companyData?.pincode || companyData?.zip_code,

  ].filter(Boolean);

  const compAddress = compAddressParts.join(', ');

  const compGst = companyData?.gst_number ? `GSTIN: ${companyData.gst_number}` : '';



  const logoFile = companyData?.company_logo;

  const logoUrl = logoFile

    ? logoFile.startsWith('http')

      ? logoFile

      : `${API_BASE_URL}/uploads/company/${logoFile}`

    : null;



  const printWindow = window.open('', '_blank');

  if (!printWindow) return;



  const htmlContent = `

    <!DOCTYPE html>

    <html>

      <head>

        <title>${compName} - Lead Management Report</title>

        <style>

          @page { size: A4 landscape; margin: 12mm; }

          body {

            font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, sans-serif;

            margin: 0; padding: 16px; color: #0F172A; background: #ffffff;

            -webkit-print-color-adjust: exact; print-color-adjust: exact;

          }

          .header-table { width: 100%; border-collapse: collapse; margin-bottom: 14px; border-bottom: 2px solid #0F172A; padding-bottom: 12px; }

          .brand-cell { vertical-align: middle; width: 50%; }

          .logo-img { max-height: 48px; max-width: 180px; object-fit: contain; margin-bottom: 4px; }

          .brand-title { font-size: 20px; font-weight: 800; color: #0F172A; letter-spacing: -0.5px; }

          .brand-subtitle { font-size: 11px; color: #64748B; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; margin-top: 4px; }

          .meta-cell { text-align: right; vertical-align: middle; font-size: 10px; color: #475569; line-height: 1.5; width: 50%; }

          .meta-cell strong { color: #0F172A; font-size: 11px; }

          .doc-bar { background: #0F172A; color: #ffffff; padding: 8px 12px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; }

          .doc-title { font-size: 12px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; }

          .doc-date { font-size: 11px; opacity: 0.9; }

          table.data-table { width: 100%; border-collapse: collapse; font-size: 10px; margin-bottom: 20px; }

          table.data-table th { background-color: #0F172A; color: #ffffff; font-weight: 800; text-align: left; padding: 8px; font-size: 9px; text-transform: uppercase; }

          table.data-table td { padding: 7px 8px; border-bottom: 1px solid #E2E8F0; }

          table.data-table tr:nth-child(even) { background-color: #F8FAFC; }

          .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 8.5px; font-weight: 800; text-transform: uppercase; }

          .footer-box { border-top: 2px solid #E2E8F0; padding-top: 8px; margin-top: 16px; font-size: 9px; color: #64748B; display: flex; justify-content: space-between; }

        </style>

      </head>

      <body>

        <table class="header-table">

          <tr>

            <td class="brand-cell">

              ${logoUrl ? `<img src="${logoUrl}" class="logo-img" alt="${compName}" /><div class="brand-title" style="display:none;">${compName}</div>` : `<div class="brand-title">${compName}</div>`}

              <div class="brand-subtitle">SOLAR LEAD MANAGEMENT REPORT</div>

            </td>

            <td class="meta-cell">

              <strong>${compName}</strong><br/>

              ${compAddress ? `${compAddress}<br/>` : ''}

              ${compEmail ? `Email: ${compEmail} ` : ''}${compPhone ? `| Ph: ${compPhone}` : ''}<br/>

              ${compWebsite ? `Web: ${compWebsite} ` : ''}${compGst ? `| ${compGst}` : ''}

            </td>

          </tr>

        </table>



        <div class="doc-bar">

          <span class="doc-title">Solar Customer Leads Directory</span>

          <span class="doc-date">Generated on ${dateStr} - Total: ${rows.length} Leads</span>

        </div>



        <table class="data-table">

          <thead>

            <tr>

              <th>#</th>

              <th>Lead ID</th>

              <th>Customer Name</th>

              <th>Mobile</th>

              <th>Location</th>

              <th>Requirement</th>

              <th>Source</th>

              <th>Assigned Rep</th>

              <th>Status</th>

              <th>Created Date</th>

            </tr>

          </thead>

          <tbody>

            ${rows

              .map(

                (r, idx) => `

              <tr>

                <td>${idx + 1}</td>

                <td><strong>${r.lead_code || `LE${String(r.id).padStart(5, '0')}`}</strong></td>

                <td><strong>${r.customer_name || ''}</strong></td>

                <td>${r.mobile_number || ''}</td>

                <td>${[r.city, r.state].filter(Boolean).join(', ') || 'N/A'}</td>

                <td>${r.solar_requirement || 'Residential'} (${r.required_kw || 1} kW)</td>

                <td>${r.lead_source || 'Other'}</td>

                <td>${r.assigned_to_name || 'Unassigned'}</td>

                <td><span class="badge" style="background:#E0F2FE; color:#0284C7;">${r.status || 'New Lead'}</span></td>

                <td>${r.created_at ? new Date(r.created_at).toLocaleDateString('en-GB') : 'N/A'}</td>

              </tr>

            `

              )

              .join('')}

          </tbody>

        </table>



        <div class="footer-box">

          <div><strong>${compName}</strong> - Internal Solar CRM Lead Management Document</div>

          <div>${dateStr}</div>

        </div>



        <script>

          window.onload = function() { setTimeout(function() { window.print(); }, 300); };

        </script>

      </body>

    </html>

  `;



  try { companyData=await loadCompanyBranding(); } catch { if(!companyData){printWindow.close();return;} }
  printWindow.document.write(brandPrintHtml(htmlContent,companyData,{logoSrc:await companyLogoData(companyData),title:'Lead directory'}));

  printWindow.document.close();

};



/* ============================================================

   MAIN COMPONENT

   ============================================================ */

export default function Leads({followupView = false}) {
  const [scheduledFollowup,setScheduledFollowup]=useState(null);

  const location = useLocation();

  const navigate = useWorkspaceNavigate();

  const [leads, setLeads] = useState([]);

  const latestLeadRequest = useRef(0);
  const [leadLoadError, setLeadLoadError] = useState('');

  const [totalCount, setTotalCount] = useState(0);

  const [loading, setLoading] = useState(false);

  const [usersList, setUsersList] = useState([]);

  const [companySettings, setCompanySettings] = useState(null);

  const { can } = usePlanFeatures();

  const { user } = useAuth();

  const isSales = Number(user?.role_id) === 3 || /sales/i.test(user?.role_name || user?.role || '');



  // View Mode: "box" (Default), "table", "grid"

  const [viewMode, setViewMode] = useState('box');

  const [sortBy, setSortBy] = useState('newest');



  // Export Modal Dialog State

  const [exportModalOpen, setExportModalOpen] = useState(false);

  const [exportFormat, setExportFormat] = useState('excel'); // "excel" or "pdf"



  const [whatsappDrawerOpen, setWhatsappDrawerOpen] = useState(false);

  const [whatsappLead, setWhatsappLead] = useState(null);



  const [aiCopilotOpen, setAiCopilotOpen] = useState(false);

  const [aiCopilotLead, setAiCopilotLead] = useState(null);



  const openAICopilot = useCallback((lead) => {

    setAiCopilotLead(lead);

    setAiCopilotOpen(true);

    setAnchorEl(null);

  }, []);



  const [scheduleSurveyOpen, setScheduleSurveyOpen] = useState(false);

  const [surveyLead, setSurveyLead] = useState(null);

  const [page, setPage] = useState(0);

  const [rowsPerPage, setRowsPerPage] = useState(12);



  const [filters, setFilters] = useState(() => ({

    ...INITIAL_FILTERS,

    status: new URLSearchParams(location.search).get('status') || '',

  }));

  const [searchInput, setSearchInput] = useState('');



  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });



  const [anchorEl, setAnchorEl] = useState(null);

  const [activeLead, setActiveLead] = useState(null);



  const duplicateGuard = useRef(null);

  const [formDialogOpen, setFormDialogOpen] = useState(false);

  const [selectedLead, setSelectedLead] = useState(null);

  const [formData, setFormData] = useState(INITIAL_FORM_STATE);

  const [formErrors, setFormErrors] = useState({});

  const [saving, setSaving] = useState(false);



  const [duplicateWarning, setDuplicateWarning] = useState(null);

  const [duplicateChecking, setDuplicateChecking] = useState(false);



  // Dynamic Pipeline Stages & Lead Sources from Admin Settings

  const [dynamicSources, setDynamicSources] = useState(LEAD_SOURCE_OPTIONS);

  const [dynamicStatuses, setDynamicStatuses] = useState(STATUS_OPTIONS);

  const [statusColorMap, setStatusColorMap] = useState({});



  // Dynamic Custom Form Fields (From Admin Settings)

  const [customFields, setCustomFields] = useState([]);



  const fetchCF = useCallback(async () => {

    try {

      const res = await api.get('/custom-fields');

      if (res.data?.success && Array.isArray(res.data.data)) {

        setCustomFields(res.data.data);

      }

    } catch (err) {

      console.error('Failed to fetch custom fields:', err);

    }

  }, []);



  useEffect(() => {

    fetchCF();

  }, [fetchCF, formDialogOpen]);



  // View Lead Modal Popup State (Centered Modal Popup)

  const [viewModalOpen, setViewModalOpen] = useState(false);

  const [viewLead, setViewLead] = useState(null);

  const [viewLoading, setViewLoading] = useState(false);

  const [viewFollowups, setViewFollowups] = useState([]);



  // All Remarks History Modal State (LIFO Timeline + Quick Add)

  const [remarksModalOpen, setRemarksModalOpen] = useState(false);

  const [remarksModalLead, setRemarksModalLead] = useState(null);

  const [remarksList, setRemarksList] = useState([]);

  const [activityPage, setActivityPage] = useState(1);

  const [activityTotal, setActivityTotal] = useState(0);

  const [loadingMoreActivity, setLoadingMoreActivity] = useState(false);



  const [editingActivity, setEditingActivity] = useState(null);

  const [activityEditText, setActivityEditText] = useState('');

  const [savingActivityEdit, setSavingActivityEdit] = useState(false);

  const [remarksLoading, setRemarksLoading] = useState(false);

  const [newRemarkText, setNewRemarkText] = useState('');

  const [newRemarkType, setNewRemarkType] = useState('Call');

  const [newRemarkSaving, setNewRemarkSaving] = useState(false);

  const [activityFilter, setActivityFilter] = useState('all');

  const [internalActivity, setInternalActivity] = useState(false);



  // Assign Dialog State

  const [assignDialogOpen, setAssignDialogOpen] = useState(false);

  const [assignedToUser, setAssignedToUser] = useState('');

  const [assigning, setAssigning] = useState(false);

  const [assignmentReason, setAssignmentReason] = useState('');



  // Follow-up Dialog State

  const [followupDialogOpen, setFollowupDialogOpen] = useState(false);

  const [followupData, setFollowupData] = useState({

    note: '',

    followup_type: 'Call',

    next_follow_up_date: '',

    status_after_followup: '',

  });

  const [followupSaving, setFollowupSaving] = useState(false);



  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const [deleting, setDeleting] = useState(false);

  const [importDialogOpen, setImportDialogOpen] = useState(false);

  const [cityOptions, setCityOptions] = useState([]);



  // Bulk Delete State

  const [selectedIds, setSelectedIds] = useState([]);

  const [bulkDeleting, setBulkDeleting] = useState(false);



  const userRole = useMemo(() => {

    return (user?.role_name || user?.role || '').toLowerCase().trim();

  }, [user]);



  const canExportData = Number(user?.role_id) === 1;
  const workspaceParams = new URLSearchParams(location.search);
  const calendarFilter = workspaceParams.get('filter') || 'today';
  const calendarDate = workspaceParams.get('date') || new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const workspaceTitle = followupView ? (calendarFilter==='all'?'All Follow-ups':calendarFilter==='overdue'?'Overdue Follow-ups':calendarFilter==='today'?"Today's Follow-up":'Follow-ups') : workspaceParams.get('status_group')==='inactive'?'Inactive Leads':(workspaceParams.has('assigned_to')||workspaceParams.get('scope')==='mine')?'Your Leads':Number(user?.role_id)===1?'All Leads':Number(user?.role_id)===2?'Team Leads':'Your Leads';
  const recordPath = (row, history=false) => `${isSales?'/sales':Number(user?.role_id)===2?'/manager':''}/leads/${row.reference || row.id}/${history?'history':'view'}`;
  const openRecord = (row,history=false) => navigate(recordPath(row,history));

  const openWhatsAppDrawer = useCallback((lead) => {

    setWhatsappLead(lead);

    setWhatsappDrawerOpen(true);

    setAnchorEl(null);

  }, []);



  const [createQuotationOpen, setCreateQuotationOpen] = useState(false);

  const [quotationLead, setQuotationLead] = useState(null);



  const handleOpenCreateQuotation = useCallback(

    (lead) => {

      const target = lead || activeLead;

      if (!target) return;

      setQuotationLead(target);

      setCreateQuotationOpen(true);

      setAnchorEl(null);

    },

    [activeLead]

  );



  const openScheduleSurvey = useCallback(

    (lead) => {

      setSurveyLead(lead || activeLead);

      setScheduleSurveyOpen(true);

      setAnchorEl(null);

    },

    [activeLead]

  );



  const indianStates = useMemo(() => State.getStatesOfCountry('IN'), []);



  const showSnackbar = useCallback((message, severity = 'success') => {

    setSnackbar({ open: true, message, severity });

  }, []);



  const fetchCompanySettings = async () => {

    try {

      const res = await getSettings();

      const data = res?.data?.data || res?.data || {};

      setCompanySettings(data);

    } catch (e) {

      console.error(e);

    }

  };



  const fetchUsers = useCallback(async () => {

    try {

      const res = await getUsers({ limit: 20 });

      const responseData = res?.data;

      if (responseData?.success) {

        setUsersList(responseData.data || []);

      }

    } catch (err) {

      console.error('Error fetching users for dropdown:', err);

    }

  }, []);



  const buildQueryParams = useCallback(

    (overrides = {}) => ({

      alert_filter: filters.alert_filter,

      next_step_type: filters.next_step_type,

      calendar_filter: followupView ? (new URLSearchParams(location.search).get('filter') || 'today') : '',
      calendar_date: new URLSearchParams(location.search).get('date') || '',
      search: filters.search,

      status: filters.status,

      priority: filters.priority,

      lead_source: filters.lead_source,

      assigned_to: new URLSearchParams(location.search).get('assigned_to') || filters.assigned_to,
      status_group: new URLSearchParams(location.search).get('status_group') || '',
      workspace_scope: new URLSearchParams(location.search).get('scope') || '',

      solar_requirement: filters.solar_requirement,

      capacity_range: filters.capacity_range,

      sort_by: sortBy,

      visit_filter: new URLSearchParams(location.search).get('visit_filter') || '',

      followup_filter: new URLSearchParams(location.search).get('followup_filter') || '',

      date_from: filters.date_from,

      date_to: filters.date_to,

      ...overrides,

    }),

    [filters, sortBy, location.search, followupView]

  );



  const fetchLeadsList = useCallback(async () => {

    const requestId = ++latestLeadRequest.current;
      setLeadLoadError('');

    setLoading(true);

    try {

      const res = await getLeads(buildQueryParams({ page: page + 1, limit: rowsPerPage }));

      if (requestId !== latestLeadRequest.current) return;

      if (res?.success) {

        setLeads(res.data || []);

        setTotalCount(res.total || 0);

      }

    } catch (err) {

      console.error(err);

      if (requestId === latestLeadRequest.current)

        { setLeadLoadError(err.response?.data?.message || 'Leads could not be loaded. Please retry.'); showSnackbar('Unable to load leads. Please try again.', 'error'); }

    } finally {

      if (requestId === latestLeadRequest.current) setLoading(false);

    }

  }, [buildQueryParams, page, rowsPerPage, showSnackbar]);
  useEffect(()=>{const refresh=()=>fetchLeadsList();window.addEventListener('lead-activity-updated',refresh);return()=>window.removeEventListener('lead-activity-updated',refresh);},[fetchLeadsList]);



  const handleQuickRemarkSubmit = useCallback(

    async (lead, rawText) => {

      if (!lead || !rawText) return;

      const formattedNote = formatQuickRemark(rawText);

      const todayDateStr = new Date().toISOString().slice(0, 10);



      try {

        // 1. Primary: Save follow-up entry

        await addFollowup(lead.id, {

          note: formattedNote,

          followup_type: 'Call',

        });



        // 2. Secondary: Update lead remark field with full payload to satisfy backend validation

        try {

          await updateLead(lead.id, {

            ...lead,

            remark: formattedNote,

          });

        } catch (updateErr) {

          console.warn('Lead main record remark update warning:', updateErr);

        }



        showSnackbar(`Remark & Follow-up saved for ${lead.customer_name || 'Lead'}`, 'success');

        fetchLeadsList();

      } catch (err) {

        console.error('Quick remark error:', err);

        showSnackbar('Failed to save remark. Please try again.', 'error');

      }

    },

    [fetchLeadsList, showSnackbar]

  );



  const handleOpenRemarksHistory = useCallback(

    async (lead) => {

      const target = lead || activeLead;

      if (!target) return;

      setRemarksModalLead(target);

      setRemarksModalOpen(true);

      setRemarksLoading(true);

      setNewRemarkText('');

      setNewRemarkType('Call');

      setInternalActivity(false);

      setActivityFilter('all');

      setAnchorEl(null);

      try {

        const res = await getActivityLogs(target.id, { filter: 'all', limit: 20 });

      setActivityPage(1); setActivityTotal(Math.max(Number(res?.data?.total) || 0, res?.data?.data?.length || 0));

        if (res?.data?.data) {

          setRemarksList(res.data.data.map((item) => ({

            ...item,

            followup_type: item.event_type,

            created_by_name: item.actor_name,

            note: item.text,

          })));

        } else {

          setRemarksList([]);

        }

      } catch (err) {

        console.error('Failed to fetch remarks history:', err);

        setRemarksList([]);

        showSnackbar('Could not load remarks history.', 'error');

      } finally {

        setRemarksLoading(false);

      }

    },

    [activeLead, showSnackbar]

  );



  const handleAddRemarkFromModal = useCallback(async () => {

    if (!newRemarkText.trim() || !remarksModalLead || newRemarkSaving) return;

    setNewRemarkSaving(true);

    const formattedNote = formatQuickRemark(newRemarkText.trim());

    try {

      await addFollowup(remarksModalLead.id, {

        note: formattedNote,

        followup_type: newRemarkType || 'Call',

        visibility: internalActivity ? 'internal' : 'all',

      });

      showSnackbar('New remark added successfully.', 'success');

      setNewRemarkText('');

      const res = await getActivityLogs(remarksModalLead.id, { filter: activityFilter, limit: 20 });

      setActivityPage(1); setActivityTotal(Math.max(Number(res?.data?.total) || 0, res?.data?.data?.length || 0));

      setRemarksList((res?.data?.data || []).map((item) => ({

        ...item, followup_type: item.event_type, created_by_name: item.actor_name, note: item.text,

      })));

      fetchLeadsList();

    } catch (err) {

      console.error('Failed to add remark:', err);

      showSnackbar(err.response?.data?.message || 'Failed to add remark.', 'error');

    } finally {

      setNewRemarkSaving(false);

    }

  }, [

    newRemarkText,

    remarksModalLead,

    newRemarkSaving,

    newRemarkType,

    internalActivity,

    activityFilter,

    showSnackbar,

    fetchLeadsList,

  ]);



  const handleActivityFilter = useCallback(async (filter) => {

    if (!remarksModalLead) return;

    setActivityFilter(filter);

    setRemarksLoading(true);

    try {

      const res = await getActivityLogs(remarksModalLead.id, { filter, limit: 20 });

      setActivityPage(1); setActivityTotal(Math.max(Number(res?.data?.total) || 0, res?.data?.data?.length || 0));

      setRemarksList((res?.data?.data || []).map((item) => ({

        ...item, followup_type: item.event_type, created_by_name: item.actor_name, note: item.text,

      })));

    } catch (err) {

      showSnackbar('Could not load activity timeline.', 'error');

    } finally { setRemarksLoading(false); }

  }, [remarksModalLead, showSnackbar]);



  useEffect(() => {

    if (!isSales) fetchUsers();

    fetchCompanySettings();



    // Fetch dynamic sources & pipeline statuses

    const fetchLeadConfigs = async () => {

      try {

        const [srcRes, statusRes] = await Promise.all([

          getLeadSources(false),

          getPipelineStatuses(false),

        ]);

        if (srcRes?.success && srcRes.data?.length > 0) {

          setDynamicSources(srcRes.data.map((s) => s.name));

        }

        if (statusRes?.success && statusRes.data?.length > 0) {

          setDynamicStatuses(statusRes.data.map((s) => s.name));

          const colorMap = {};

          statusRes.data.forEach((s) => {

            colorMap[s.name] = s.color_code;

          });

          setStatusColorMap(colorMap);

        }

      } catch (err) {

        console.warn('Could not load dynamic lead config, using standard defaults:', err.message);

      }

    };

    fetchLeadConfigs();

  }, [fetchUsers, isSales]);



  useEffect(() => {

    fetchLeadsList();

  }, [fetchLeadsList]);
  useEffect(()=>{const refresh=()=>fetchLeadsList();window.addEventListener('crm-assistant-action',refresh);return()=>window.removeEventListener('crm-assistant-action',refresh);},[fetchLeadsList]);




  // Filtering, sorting and counts are computed together before API pagination.

  const processedLeads = leads;



  const resetForm = useCallback(() => {

    setSelectedLead(null);

    setFormData(INITIAL_FORM_STATE);

    setFormErrors({});

    const rajState = indianStates.find((s) => s.name === 'Rajasthan');

    setCityOptions(rajState ? City.getCitiesOfState('IN', rajState.isoCode) : []);

    setDuplicateWarning(null);

    setDuplicateChecking(false);

  }, [indianStates]);



  const openCreateDialog = useCallback(() => {

    resetForm();

    setFormDialogOpen(true);

  }, [resetForm]);



  const createHandledRef = useRef(false);



  const handleCloseDialog = useCallback(() => {

    if (saving) return;

    setFormDialogOpen(false);

    setSelectedLead(null);

    setDuplicateWarning(null);

    const params = new URLSearchParams(window.location.search);

    if (params.get('create') === 'true') {

      params.delete('create');

      const remaining = params.toString();

      navigate(remaining ? `${location.pathname}?${remaining}` : location.pathname, {

        replace: true,

      });

    }

  }, [saving, location.pathname, navigate]);



  useEffect(() => {

    const params = new URLSearchParams(location.search);

    if (params.get('create') === 'true') {

      if (!createHandledRef.current) {

        createHandledRef.current = true;

        openCreateDialog();

      }

      params.delete('create');

      const remaining = params.toString();

      navigate(remaining ? `${location.pathname}?${remaining}` : location.pathname, {

        replace: true,

      });

    } else {

      createHandledRef.current = false;

    }

  }, [location.search, location.pathname, navigate, openCreateDialog]);



  const openEditDialog = useCallback(

    async (lead) => {

      const target = lead || activeLead;

      if (!target) return;

      setSelectedLead(target);



      let initialCustomFields = target.custom_fields || {};

      try {

        const details = await getLeadById(target.id);

        if (details?.data?.custom_fields) {

          initialCustomFields = details.data.custom_fields;

        }

      } catch (_) {}

      if (target.state) {

        const stateObj = indianStates.find((s) => s.name === target.state);

        setCityOptions(stateObj ? City.getCitiesOfState('IN', stateObj.isoCode) : []);

      } else {

        setCityOptions([]);

      }



      setFormData({

        customer_name: target.customer_name || '',

        mobile_number: target.mobile_number || '',

        alternate_number: target.alternate_number || '',

        email: target.email || '',

        address: target.address || '',

        city: target.city || '',

        state: target.state || '',

        pincode: target.pincode || '',

        solar_requirement: target.solar_requirement || 'Residential',

        interest_status: target.interest_status || 'Pending',

        required_kw: target.required_kw ?? '',

        remark: target.remark || '',

        lead_source: target.lead_source || 'Website',

        priority: target.priority || 'Medium',

        status: target.status || 'New Lead',

        assigned_to: target.assigned_to || '',

        next_follow_up_date: target.next_follow_up_date

          ? target.next_follow_up_date.slice(0, 10)

          : '',

        next_action: target.next_action || '',

        next_follow_up_time: String(target.next_follow_up_time || '').slice(0, 5),

        site_visit_date: target.site_visit_date ? target.site_visit_date.slice(0, 10) : '',

        quotation_amount: target.quotation_amount || '',

        dob: target.dob ? target.dob.slice(0, 10) : '',

        anniversary_date: target.anniversary_date ? target.anniversary_date.slice(0, 10) : '',

        custom_fields: initialCustomFields,

      });

      setFormErrors({});

      setDuplicateWarning(null);

      setFormDialogOpen(true);

      setAnchorEl(null);

    },

    [indianStates, activeLead]

  );



  const handleStateChange = useCallback(

    (e) => {

      const stateName = e.target.value;

      setFormData((prev) => ({ ...prev, state: stateName, city: '' }));

      const stateObj = indianStates.find((s) => s.name === stateName);

      if (stateObj) {

        setCityOptions(City.getCitiesOfState('IN', stateObj.isoCode));

      } else {

        setCityOptions([]);

      }

    },

    [indianStates]

  );



  const handleCityChange = useCallback((e) => {

    setFormData((prev) => ({ ...prev, city: e.target.value }));

  }, []);



  const handleFormFieldChange = useCallback((field, value) => {

    setFormData((prev) => ({ ...prev, [field]: value }));

    setFormErrors((prev) => ({ ...prev, [field]: undefined }));

  }, []);



  const validateForm = useCallback(() => {

    const errors = {};

    if (isSales && selectedLead) {

      if (formData.interest_status === 'Interested' && Number(formData.required_kw) <= 0)

        errors.required_kw = 'Enter a positive required capacity';



      setFormErrors(errors);

      return Object.keys(errors).length === 0;

    }

    if (!formData.customer_name.trim()) errors.customer_name = 'Customer Name is required';

    if (!formData.mobile_number.trim()) {

      errors.mobile_number = 'Mobile Number is required';

    } else if (!/^[6-9]\d{9}$/.test(normalizeMobile(formData.mobile_number))) {

      errors.mobile_number = 'Enter valid 10-digit mobile number';

    }



    if (formData.email && !/\S+@\S+\.\S+/.test(formData.email)) {

      errors.email = 'Enter valid email address';

    }



    customFields.forEach((cf) => {

      if (cf.is_required) {

        const val = formData.custom_fields?.[cf.id];

        if (val === undefined || val === null || String(val).trim() === '') {

          errors[`cf_${cf.id}`] = `${cf.field_name} is required`;

        }

      }

    });



    setFormErrors(errors);

    return Object.keys(errors).length === 0;

  }, [formData, customFields, isSales, selectedLead]);



  const handleFormSubmit = useCallback(async () => {

    if (

      !['Won', 'Lost', 'Invalid', 'Not Interested'].includes(formData.status) &&

      (!formData.next_action.trim() ||

        !formData.next_follow_up_date ||

        !formData.next_follow_up_time)

    ) {

      showSnackbar('Active leads require next action, date and exact time.', 'error');

      return;

    }

    if (!validateForm()) return;

    setSaving(true);

    try {

      const approval = await duplicateGuard.current?.confirm();

      if (approval === null) return;

      const payload = {

        ...formData,

        ...approval,

        mobile_number: normalizeMobile(formData.mobile_number),

        alternate_number: normalizeMobile(formData.alternate_number),

      };

      if (!payload.assigned_to) delete payload.assigned_to;

      if (!payload.next_follow_up_date) delete payload.next_follow_up_date;

      if (!payload.site_visit_date) delete payload.site_visit_date;

      if (!payload.dob) delete payload.dob;

      if (!payload.anniversary_date) delete payload.anniversary_date;

      payload.custom_fields = formData.custom_fields || {};



      if (selectedLead) {

        const salesFields = [

          'next_action',

          'next_follow_up_time',

          'interest_status',

          'required_kw',

          'remark',

          'priority',

          'next_follow_up_date',

          'site_visit_date',

          'quotation_amount',

        ];

        const updatePayload = isSales

          ? Object.fromEntries(

              salesFields

                .filter((key) => payload[key] !== undefined)

                .map((key) => [key, payload[key]])

            )

          : payload;

        await updateLead(selectedLead.id, updatePayload);

        showSnackbar('Lead updated successfully.');

      } else {

        await createLead(payload);

        showSnackbar('New lead created successfully.');

      }

      setFormDialogOpen(false);

      resetForm();

      const searchParams = new URLSearchParams(window.location.search);

      if (searchParams.get('create') === 'true') {

        searchParams.delete('create');

        const remaining = searchParams.toString();

        navigate(remaining ? `${location.pathname}?${remaining}` : location.pathname, {

          replace: true,

        });

      }

      fetchLeadsList();

    } catch (err) {

      console.error(err);

      if (err.response?.data?.code === 'DUPLICATE_RECORD')

        duplicateGuard.current?.conflict(err.response.data.duplicates);

      showSnackbar(err.response?.data?.message || 'Unable to save lead.', 'error');

    } finally {

      setSaving(false);

    }

  }, [validateForm, formData, selectedLead, showSnackbar, resetForm, fetchLeadsList, isSales]);



  // Open View Lead Profile Modal Popup

  const openViewModal = useCallback(

    async (lead) => {

      const target = lead || activeLead;

      if (!target) return;

      setViewLead(target);

      setViewModalOpen(true);

      setViewLoading(true);

      setAnchorEl(null);

      try {

        const details = await getLeadById(target.id);

        if (details?.data) setViewLead(details.data);

        const followups = await getFollowups(target.id);

        if (followups?.data) setViewFollowups(followups.data);

      } catch (err) {

        console.error(err);

      } finally {

        setViewLoading(false);

      }

    },

    [activeLead]

  );



  useEffect(() => {

    const view = new URLSearchParams(location.search).get('view');

    if (/^\d+$/.test(view || '')) navigate(`${isSales?'/sales':Number(user?.role_id)===2?'/manager':''}/leads/${view}/view`,{replace:true});

  }, [location.search, openViewModal]);



  // Open Assign Dialog Modal

  const openAssignModal = useCallback(

    (lead) => {

      const target = lead || activeLead;

      if (!target) return;

      setActiveLead(target);

      setAssignedToUser(target.assigned_to || '');

      setAssignmentReason('');

      setAssignDialogOpen(true);

      setAnchorEl(null);

    },

    [activeLead]

  );



  const handleAssignSubmit = useCallback(async () => {

    if (!activeLead) return;

    setAssigning(true);

    try {

      await assignLead(activeLead.id, { assigned_to: assignedToUser || null, reason: assignmentReason.trim() || undefined });

      showSnackbar('Lead assigned successfully.');

      setAssignDialogOpen(false);

      fetchLeadsList();

    } catch (err) {

      console.error(err);

      showSnackbar(err.response?.data?.message || 'Unable to assign lead.', 'error');

    } finally {

      setAssigning(false);

    }

  }, [assignedToUser, assignmentReason, activeLead, fetchLeadsList, showSnackbar]);



  // Open Followup Dialog Modal

  const openFollowupModal = useCallback(

    (lead) => {

      const target = lead || activeLead;

      if (!target) return;

      setActiveLead(target);

      setFollowupData({

        note: '',

        followup_type: 'Call',

        next_follow_up_date: '',

        status_after_followup: target.status || '',

      });

      setFollowupDialogOpen(true);

      setAnchorEl(null);

    },

    [activeLead]

  );



  const handleFollowupSubmit = useCallback(async () => {

    if (!followupData.note.trim() || !activeLead) return;

    setFollowupSaving(true);

    try {

      await addFollowup(activeLead.id, {

        note: followupData.note,

        followup_type: followupData.followup_type,

        follow_up_date: followupData.next_follow_up_date || undefined,

        status_after_followup: followupData.status_after_followup || undefined,

      });

      showSnackbar('Follow-up logged successfully.');

      setFollowupDialogOpen(false);

      fetchLeadsList();

    } catch (err) {

      console.error(err);

      showSnackbar(err.response?.data?.message || 'Unable to save follow-up.', 'error');

    } finally {

      setFollowupSaving(false);

    }

  }, [followupData, activeLead, fetchLeadsList, showSnackbar]);



  const openDeleteDialog = useCallback(

    (lead) => {

      const target = lead || activeLead;

      if (!target) return;

      setActiveLead(target);

      setDeleteDialogOpen(true);

      setAnchorEl(null);

    },

    [activeLead]

  );



  const handleDeleteConfirm = useCallback(async () => {

    if (!activeLead) return;

    setDeleting(true);

    try {

      await deleteLead(activeLead.id);

      showSnackbar('Lead deleted successfully.');

      setSelectedIds((prev) => prev.filter((id) => id !== activeLead.id));

      setDeleteDialogOpen(false);

      fetchLeadsList();

    } catch (err) {

      console.error(err);

      showSnackbar(err.response?.data?.message || 'Unable to delete lead.', 'error');

    } finally {

      setDeleting(false);

    }

  }, [activeLead, fetchLeadsList, showSnackbar]);



  const handleToggleSelect = useCallback((id) => {

    setSelectedIds((prev) =>

      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]

    );

  }, []);



  const handleSelectAll = useCallback(() => {

    setSelectedIds(previous => [...new Set([...previous, ...processedLeads.map(row => row.id)])]);

  }, [processedLeads]);



  const handleDeselectAll = useCallback(() => {

    setSelectedIds([]);

  }, []);



  const handleBulkDelete = useCallback(async () => {

    if (selectedIds.length === 0) return;

    setBulkDeleting(true);

    try {

      const res = await bulkDeleteLeads(selectedIds);

      if (res?.success) {

        showSnackbar(res.message || `${selectedIds.length} leads deleted successfully.`);

        setSelectedIds([]);

        fetchLeadsList();

      } else {

        showSnackbar(res?.message || 'Failed to delete selected leads.', 'error');

      }

    } catch (err) {

      console.error(err);

      showSnackbar(err.response?.data?.message || 'Failed to delete selected leads.', 'error');

    } finally {

      setBulkDeleting(false);

    }

  }, [selectedIds, showSnackbar, fetchLeadsList]);



  const handleMenuOpen = useCallback((event, lead) => {

    event.stopPropagation();

    setAnchorEl(event.currentTarget);

    setActiveLead(lead);

  }, []);



  useEffect(() => {

    const sidebarParams = new URLSearchParams(location.search);
    if (sidebarParams.has('assigned_to') || sidebarParams.has('scope') || sidebarParams.has('status_group') || !location.search) {
      setFilters(previous => ({ ...previous, status: sidebarParams.get('status') || '', assigned_to: sidebarParams.get('assigned_to') || '' }));
      setPage(0);
    }
    const status = new URLSearchParams(location.search).get('status');

    if (status !== null) {

      setFilters((previous) => ({ ...previous, status }));

      setPage(0);

    }

  }, [location.search]);



  const editLinkHandled=useRef('');
  useEffect(()=>{const id=new URLSearchParams(location.search).get('edit');if(!id){editLinkHandled.current='';return;}if(editLinkHandled.current===id)return;editLinkHandled.current=id;getLeadById(id).then(response=>{const row=response.data;if(!row)throw Error();openEditDialog(row);}).catch(()=>showSnackbar('Could not open this lead for editing.','error'));},[location.search,openEditDialog]);

  const handleMenuClose = useCallback(() => {

    setAnchorEl(null);

  }, []);



  useEffect(() => { if (selectedIds.length) setAnchorEl(null); }, [selectedIds.length]);

  useEffect(() => { setSelectedIds([]); }, [filters, sortBy]);



  const handleSearchKeyDown = useCallback(

    (e) => {

      if (e.key === 'Enter') {

        setPage(0);

        setFilters((prev) => ({ ...prev, search: searchInput }));

      }

    },

    [searchInput]

  );



  const handleSearchBlur = useCallback(() => {

    setPage(0);

    setFilters((prev) => ({ ...prev, search: searchInput }));

  }, [searchInput]);



  const handleFilterChange = useCallback((field, value) => {

    setPage(0);

    setFilters((prev) => ({ ...prev, [field]: value }));

  }, []);



  const handleResetFilters = useCallback(() => {

    setFilters(INITIAL_FILTERS);

    setSearchInput('');

    setSortBy('newest');

    setPage(0);

  }, []);



  const handleRefresh = useCallback(() => {

    fetchLeadsList();

  }, [fetchLeadsList]);



  const handleCall = useCallback((mobile) => {

    if (!mobile) return;

    window.location.href = `tel:${mobile}`;

  }, []);



  const handleExportSubmit = useCallback(() => {

    setExportModalOpen(false);

    if (exportFormat === 'excel') {

      const headers = [

        'Lead ID',

        'Customer Name',

        'Mobile Number',

        'Email',

        'City',

        'State',

        'Requirement',

        'Required kW',

        'Source',

        'Priority',

        'Status',

        'Assigned To',

        'Created Date',

      ];

      const data = processedLeads.map((r, idx) => ({

        'S.No': idx + 1,

        'Lead ID': r.lead_code || `LE${String(r.id).padStart(5, '0')}`,

        'Customer Name': r.customer_name || '',

        'Mobile Number': r.mobile_number || '',

        Email: r.email || '',

        City: r.city || '',

        State: r.state || '',

        Requirement: r.solar_requirement || '',

        'Required kW': r.required_kw || '',

        Source: r.lead_source || '',

        Priority: r.priority || '',

        Status: r.status || '',

        'Assigned To': r.assigned_to_name || 'Unassigned',

        'Created Date': r.created_at ? new Date(r.created_at).toLocaleDateString('en-GB') : '',

      }));

      const worksheet = XLSX.utils.json_to_sheet(data);

      const workbook = XLSX.utils.book_new();

      XLSX.utils.book_append_sheet(workbook, worksheet, 'Leads Data');

      XLSX.writeFile(workbook, `Solar_Leads_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);

      showSnackbar('Leads exported to Excel successfully.');

    } else {

      exportLeadsToPdf(processedLeads, companySettings);

      showSnackbar('Leads PDF report opened for printing.');

    }

  }, [exportFormat, processedLeads, companySettings, showSnackbar]);



  const hasActiveFilters = Boolean(

    filters.search ||

    filters.status ||

    filters.priority ||

    filters.lead_source ||

    filters.assigned_to ||

    filters.solar_requirement ||

    filters.capacity_range ||

    filters.date_from ||

    filters.date_to ||

    sortBy !== 'newest'

  );



  return (

    <Box

      sx={{

        backgroundColor: COLORS.bg,

        minHeight: '100vh',

        p: 2,

        boxSizing: 'border-box',

        width: '100%',

      }}

    >

      <Box sx={{ width: '100%', maxWidth: '100%', mx: 'auto' }}>

        <LeadWorkspaceToolbar title={workspaceTitle} filters={filters} onApply={values=>{const {sort_by,...next}=values;setFilters(next);if(sort_by)setSortBy(sort_by);setPage(0);}} onReset={handleResetFilters}
          users={usersList} sources={dynamicSources} statuses={dynamicStatuses} viewMode={viewMode} onView={setViewMode} onCreate={openCreateDialog} onImport={()=>setImportDialogOpen(true)} onExport={()=>setExportModalOpen(true)} onRefresh={handleRefresh}
          isAdmin={canExportData && can('has_csv_import_export')} allowImport={!isSales && can('has_csv_import_export')} isSales={isSales} loading={loading} total={totalCount} followupView={followupView} calendarFilter={calendarFilter} calendarDate={calendarDate} onCalendar={(filter,date)=>{const q=new URLSearchParams(location.search);q.set('filter',filter);if(date)q.set('date',date);navigate(`${location.pathname}?${q}`);setPage(0);}} />

        {leadLoadError && <MuiAlert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" onClick={fetchLeadsList}>Retry</Button>}>{leadLoadError}</MuiAlert>}
        {Number(user?.role_id) === 2 && !followupView && (workspaceParams.get('scope') === 'mine' || workspaceParams.get('assigned_to') === String(user?.id)) && <MuiAlert severity="info" sx={{ mb: 2 }} action={<Button color="inherit" onClick={() => { handleResetFilters(); navigate('/manager/leads'); }}>View team leads</Button>}>Your Leads shows records assigned directly to you. Open Team Leads to see your sales team's records.</MuiAlert>}
        {/* BULK ACTIONS AND ARCHIVE WORKSPACE */}

        <LeadLifecycleTools selectedIds={selectedIds} leads={processedLeads} users={usersList}

          roleId={user?.role_id} statuses={STATUS_OPTIONS} onSelectAll={handleSelectAll} onClear={handleDeselectAll}

          onDone={successfulIds => { setSelectedIds(previous => previous.filter(id => !successfulIds.includes(id))); fetchLeadsList(); }} />



        {/* MAIN DATA CONTENT (BOX LIST / TABLE / GRID) */}

        {loading ? (

          <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>

            {Array.from({ length: 4 }).map((_, i) => (

              <Skeleton key={i} variant="rounded" height={120} sx={{ borderRadius: '12px' }} />

            ))}

          </Box>

        ) : processedLeads.length === 0 ? (

          <Paper elevation={0} sx={{ ...cardSx, p: 4, textAlign: 'center' }}>

            <EmptyState onAdd={openCreateDialog} />

          </Paper>

        ) : viewMode !== 'table' ? (

          /* ================= DEFAULT BOX LIST VIEW ================= */

          <Box sx={{ width: '100%', display: 'grid', gridTemplateColumns:'1fr', gap: 2 }}>

            {processedLeads.map(row => <LeadConceptCard key={row.id} lead={row} selected={selectedIds.includes(row.id)} selectable hideActions={selectedIds.length > 0}

              onSelect={() => handleToggleSelect(row.id)} onCall={() => handleCall(row.mobile_number)} onWhatsApp={() => openWhatsAppDrawer(row)}

              onQuote={() => handleOpenCreateQuotation(row)} onMenu={event => handleMenuOpen(event, row)} onActivity={() => openRecord(row,true)} onEdit={()=>openEditDialog(row)} onView={()=>openRecord(row)} onFollowup={()=>setScheduledFollowup(row)}

              onCustomer={!isSales ? () => navigate(`/customers/${row.customer_id}`) : undefined}

              onProject={!isSales && row.linked_project ? () => navigate(`/projects/${row.linked_project.project_uuid || row.linked_project.id}`) : undefined}

              onPrimary={event => {

                const action = row.primary_action?.type;

                if (action === 'call') handleCall(row.mobile_number);

                else if (action === 'quote') handleOpenCreateQuotation(row);

                else if (action === 'survey' && can('has_site_survey')) openScheduleSurvey(row);

                else if (action === 'followup') openFollowupModal(row);

                else if (action === 'project' && !isSales) navigate(`/projects/${row.linked_project.project_uuid || row.linked_project.id}`);

                else if (action === 'reopen') handleMenuOpen(event, row);

                else handleOpenRemarksHistory(row);

              }} />)}

          </Box>

        ) : (

          <LeadSummaryViews mode={viewMode} leads={processedLeads} selectedIds={selectedIds}

            selectable hideActions={selectedIds.length > 0} onSelect={handleToggleSelect} onMenu={handleMenuOpen}

            onActivity={row=>openRecord(row,true)} onEdit={openEditDialog} onView={row=>openRecord(row)} onFollowup={setScheduledFollowup} />

        )}



        {/* PAGINATION */}

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>

          <TablePagination

            component="div"

            count={totalCount}

            page={page}

            onPageChange={(e, newPage) => setPage(newPage)}

            rowsPerPage={rowsPerPage}

            onRowsPerPageChange={(e) => {

              setRowsPerPage(parseInt(e.target.value, 10));

              setPage(0);

            }}

            rowsPerPageOptions={[6, 12, 24, 48]}

            sx={{

              '& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows': {

                fontSize: '0.72rem',

                color: COLORS.textSecondary,

              },

              '& .MuiTablePagination-select': { fontSize: '0.72rem' },

            }}

          />

        </Box>

      </Box>



      {scheduledFollowup&&<LeadFollowupDialog lead={scheduledFollowup} onClose={()=>setScheduledFollowup(null)} onSaved={fetchLeadsList}/>}
      {/* FIXED 3-DOTS ACTIONS CONTEXT MENU */}

      <LeadActionsMenu anchorEl={selectedIds.length ? null : anchorEl} lead={activeLead} onClose={handleMenuClose} onSurvey={openScheduleSurvey}

        onCallLog={openFollowupModal} onQuote={handleOpenCreateQuotation} onAssign={openAssignModal} onProfile={row=>openRecord(row)} onFollowup={setScheduledFollowup}

        onActivity={row=>openRecord(row,true)} onAI={openAICopilot} onEdit={openEditDialog} onArchive={openDeleteDialog}

        onCall={row => handleCall(row.mobile_number)} onRevise={row => navigate(`/quotations?edit=${row.linked_quotation.id}`)}

        onCustomer={!isSales ? row => navigate(`/customers/${row.customer_id}`) : undefined}

        onProject={!isSales ? row => navigate(`/projects/${row.linked_project?.project_uuid || row.linked_project?.id}`) : undefined}

        canAssign={!isSales} canSurvey={can('has_site_survey')} statuses={STATUS_OPTIONS} onUpdated={fetchLeadsList} />



      {/* ================= EXPORT DIALOG MODAL (EXCEL VS PDF RADIO SELECTION) ================= */}

      <Dialog

        open={exportModalOpen}

        onClose={() => setExportModalOpen(false)}

        maxWidth="xs"

        fullWidth

        PaperProps={{ sx: { borderRadius: '14px', p: 0, overflow: 'hidden' } }}

      >

        <Box

          sx={{

            display: 'flex',

            alignItems: 'center',

            justifyContent: 'space-between',

            px: 2.5,

            py: 1.8,

            backgroundColor: COLORS.primary,

            color: '#FFFFFF',

          }}

        >

          <Typography sx={{ fontWeight: 800, fontSize: '0.95rem' }}>Export Lead Records</Typography>

          <IconButton

            size="small"

            onClick={() => setExportModalOpen(false)}

            sx={{ color: '#FFFFFF', opacity: 0.8 }}

          >

            <CloseIcon fontSize="small" />

          </IconButton>

        </Box>



        <DialogContent sx={{ p: 2.5 }}>

          <Typography sx={{ fontSize: '0.8rem', color: "#111827", mb: 2 }}>

            Select your preferred report export format:

          </Typography>



          <FormControl component="fieldset" fullWidth>

            <RadioGroup value={exportFormat} onChange={(e) => setExportFormat(e.target.value)}>

              <Paper

                elevation={0}

                onClick={() => setExportFormat('excel')}

                sx={{

                  p: 1.5,

                  mb: 1.5,

                  borderRadius: '10px',

                  border: `1.5px solid ${exportFormat === 'excel' ? COLORS.primary : COLORS.border}`,

                  backgroundColor: exportFormat === 'excel' ? COLORS.primarySoft : '#FFFFFF',

                  cursor: 'pointer',

                }}

              >

                <FormControlLabel

                  value="excel"

                  control={

                    <Radio

                      size="small"

                      sx={{ color: COLORS.primary, '&.Mui-checked': { color: COLORS.primary } }}

                    />

                  }

                  label={

                    <Box>

                      <Typography

                        sx={{ fontWeight: 800, fontSize: '0.85rem', color: "#111827" }}

                      >

                        📊 Excel Spreadsheet (.xlsx)

                      </Typography>

                      <Typography sx={{ fontSize: '0.72rem', color: "#111827" }}>

                        Download complete formatted spreadsheet data.

                      </Typography>

                    </Box>

                  }

                />

              </Paper>



              <Paper

                elevation={0}

                onClick={() => setExportFormat('pdf')}

                sx={{

                  p: 1.5,

                  borderRadius: '10px',

                  border: `1.5px solid ${exportFormat === 'pdf' ? COLORS.primary : COLORS.border}`,

                  backgroundColor: exportFormat === 'pdf' ? COLORS.primarySoft : '#FFFFFF',

                  cursor: 'pointer',

                }}

              >

                <FormControlLabel

                  value="pdf"

                  control={

                    <Radio

                      size="small"

                      sx={{ color: COLORS.primary, '&.Mui-checked': { color: COLORS.primary } }}

                    />

                  }

                  label={

                    <Box>

                      <Typography

                        sx={{ fontWeight: 800, fontSize: '0.85rem', color: "#111827" }}

                      >

                        📄 Professional PDF Document (.pdf)

                      </Typography>

                      <Typography sx={{ fontSize: '0.72rem', color: "#111827" }}>

                        Print-ready PDF report with Company Logo &amp; Header details.

                      </Typography>

                    </Box>

                  }

                />

              </Paper>

            </RadioGroup>

          </FormControl>

        </DialogContent>



        <DialogActions sx={{ px: 2.5, py: 1.8, borderTop: `1px solid ${COLORS.border}`, gap: 1 }}>

          <Button

            variant="outlined"

            onClick={() => setExportModalOpen(false)}

            sx={outlinedButtonSx}

          >

            Cancel

          </Button>

          <Button

            variant="contained"

            onClick={handleExportSubmit}

            startIcon={<DownloadIcon sx={{ fontSize: 16 }} />}

            sx={primaryButtonSx}

          >

            Download Report

          </Button>

        </DialogActions>

      </Dialog>



      {/* ================= VIEW LEAD PROFILE POPUP MODAL (DIALOG) ================= */}

      <Dialog

        open={viewModalOpen}

        onClose={() => setViewModalOpen(false)}

        maxWidth="sm"

        fullWidth

        PaperProps={{ sx: { borderRadius: '14px', p: 0, overflow: 'hidden' } }}

      >

        <Box

          sx={{

            display: 'flex',

            alignItems: 'center',

            justifyContent: 'space-between',

            px: 2.5,

            py: 1.8,

            backgroundColor: COLORS.primary,

            color: '#FFFFFF',

          }}

        >

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>

            <PersonIcon sx={{ color: COLORS.secondary, fontSize: '1.2rem' }} />

            <Typography sx={{ fontWeight: 800, fontSize: '0.95rem' }}>

              Lead Profile Details

            </Typography>

          </Box>

          <IconButton

            size="small"

            onClick={() => setViewModalOpen(false)}

            sx={{ color: '#FFFFFF', opacity: 0.8 }}

          >

            <CloseIcon fontSize="small" />

          </IconButton>

        </Box>



        {viewLoading ? (

          <Box sx={{ p: 4, textAlign: 'center' }}>

            <CircularProgress size={30} sx={{ color: COLORS.primary }} />

          </Box>

        ) : viewLead ? (

          <DialogContent

            sx={{ p: 2.5, maxHeight: '75vh', overflowY: 'auto', ...customScrollbarSx }}

          >

            <Box sx={{ mb: 2 }}>

              <Typography sx={{ fontWeight: 800, fontSize: '1.1rem', color: "#111827" }}>

                {viewLead.customer_name}

              </Typography>

              <DuplicateLinks record={viewLead} />

              <Typography sx={{ fontSize: '0.78rem', color: "#111827" }}>

                Lead ID:{' '}

                <strong>{viewLead.lead_code || `LE${String(viewLead.id).padStart(5, '0')}`}</strong>

              </Typography>

              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>

                <StatusChip status={viewLead.status} />

                <PriorityChip priority={viewLead.priority} />

              </Stack>

            </Box>



            <Divider sx={{ my: 1.5 }} />



            <Grid container spacing={1.5}>

              <Grid size={{ xs: 6 }}>

                <FieldLabel>Mobile Number</FieldLabel>

                <Typography

                  sx={{ fontSize: '0.85rem', fontWeight: 700, color: "#111827" }}

                >

                  {viewLead.mobile_number}

                </Typography>

              </Grid>

              <Grid size={{ xs: 6 }}>

                <FieldLabel>Email Address</FieldLabel>

                <Typography

                  sx={{ fontSize: '0.85rem', fontWeight: 600, color: "#111827" }}

                >

                  {viewLead.email || 'N/A'}

                </Typography>

              </Grid>

              <Grid size={{ xs: 6 }}>

                <FieldLabel>Location</FieldLabel>

                <Typography

                  sx={{ fontSize: '0.85rem', fontWeight: 600, color: "#111827" }}

                >

                  {[viewLead.city, viewLead.state].filter(Boolean).join(', ') || 'N/A'}

                </Typography>

              </Grid>

              <Grid size={{ xs: 6 }}>

                <FieldLabel>Solar Requirement</FieldLabel>

                <Typography sx={{ fontSize: '0.85rem', fontWeight: 700, color: "#111827" }}>

                  {viewLead.solar_requirement || 'Residential'} ({viewLead.required_kw || 1} kW)

                </Typography>

              </Grid>

              <Grid size={{ xs: 6 }}>

                <FieldLabel>Assigned Sales Rep</FieldLabel>

                <Typography

                  sx={{ fontSize: '0.85rem', fontWeight: 600, color: "#111827" }}

                >

                  {viewLead.assigned_to_name || 'Unassigned'}

                </Typography>

              </Grid>

              <Grid size={{ xs: 6 }}>

                <FieldLabel>Lead Source</FieldLabel>

                <Typography

                  sx={{ fontSize: '0.85rem', fontWeight: 600, color: "#111827" }}

                >

                  {viewLead.lead_source || 'N/A'}

                </Typography>

              </Grid>

              {viewLead.dob && (

                <Grid size={{ xs: 6 }}>

                  <FieldLabel>Date of Birth</FieldLabel>

                  <Typography

                    sx={{ fontSize: '0.85rem', fontWeight: 600, color: "#111827" }}

                  >

                    🎂 {formatDate(viewLead.dob)}

                  </Typography>

                </Grid>

              )}

              {viewLead.anniversary_date && (

                <Grid size={{ xs: 6 }}>

                  <FieldLabel>Anniversary Date</FieldLabel>

                  <Typography

                    sx={{ fontSize: '0.85rem', fontWeight: 600, color: "#111827" }}

                  >

                    💍 {formatDate(viewLead.anniversary_date)}

                  </Typography>

                </Grid>

              )}

              {Array.isArray(viewLead.custom_field_details) &&

                viewLead.custom_field_details.length > 0 &&

                viewLead.custom_field_details.map((cf, idx) => (

                  <Grid size={{ xs: 6 }} key={idx}>

                    <FieldLabel>{cf.field_name}</FieldLabel>

                    <Typography

                      sx={{ fontSize: '0.85rem', fontWeight: 700, color: "#111827" }}

                    >

                      {cf.value || '-'}

                    </Typography>

                  </Grid>

                ))}

            </Grid>



            <Divider sx={{ my: 2 }} />



            <Box

              sx={{

                display: 'flex',

                justifyContent: 'space-between',

                alignItems: 'center',

                mb: 1.5,

              }}

            >

              <Typography

                sx={{

                  fontSize: '0.78rem',

                  fontWeight: 800,

                  color: "#111827",

                  textTransform: 'uppercase',

                }}

              >

                Lead Activity

              </Typography>

              <Button

                size="small"

                variant="text"

                onClick={() => {

                  const target = viewLead;

                  setViewModalOpen(false);

                  handleOpenRemarksHistory(target);

                }}

                sx={{

                  fontSize: '0.72rem',

                  fontWeight: 700,

                  p: 0,

                  textTransform: 'none',

                  color: COLORS.primary,

                }}

              >

                + Add / Manage Remarks

              </Button>

            </Box>



            {viewFollowups.length === 0 && !viewLead.initial_remark && !viewLead.remark ? (

              <Typography sx={{ fontSize: '0.75rem', color: "#111827" }}>

                No follow-up records logged yet.

              </Typography>

            ) : (

              <Stack spacing={1}>

                {viewFollowups.map((f, idx) => (

                  <Box

                    key={f.id}

                    sx={{

                      p: 1.2,

                      borderRadius: '8px',

                      backgroundColor: '#F8FAFC',

                      border: `1px solid ${idx === 0 ? '#93C5FD' : COLORS.border}`,

                    }}

                  >

                    <Box

                      sx={{

                        display: 'flex',

                        justifyContent: 'space-between',

                        alignItems: 'center',

                        mb: 0.5,

                      }}

                    >

                      <Stack direction="row" alignItems="center" spacing={0.6}>

                        {idx === 0 && (

                          <Chip

                            label="Latest"

                            size="small"

                            sx={{

                              height: 16,

                              fontSize: '0.58rem',

                              fontWeight: 800,

                              bgcolor: '#DCFCE7',

                              color: '#166534',

                            }}

                          />

                        )}

                        <Chip

                          label={f.followup_type || 'Call'}

                          size="small"

                          sx={{

                            height: 16,

                            fontSize: '0.6rem',

                            fontWeight: 700,

                            bgcolor: '#EFF6FF',

                            color: '#1E40AF',

                          }}

                        />

                        <Typography

                          sx={{ fontSize: '0.72rem', fontWeight: 700, color: "#111827" }}

                        >

                          {f.created_by_name || 'Staff'}

                        </Typography>

                      </Stack>

                      <Typography sx={{ fontSize: '0.68rem', color: "#111827" }}>

                        {formatDateTime(f.created_at)}

                      </Typography>

                    </Box>

                    <Typography

                      sx={{

                        fontSize: '0.78rem',

                        color: "#111827",

                        fontWeight: 500,

                        wordBreak: 'break-word',

                      }}

                    >

                      {f.note}

                    </Typography>

                  </Box>

                ))}

              </Stack>

            )}

          </DialogContent>

        ) : null}



        <DialogActions

          sx={{ p: 2, borderTop: `1px solid ${COLORS.border}`, justifyContent: 'space-between' }}

        >

          <Stack direction="row" spacing={1}>

            {viewLead && (

              <>

                <Button

                  size="small"

                  startIcon={<CallIcon sx={{ fontSize: 14 }} />}

                  onClick={() => handleCall(viewLead.mobile_number)}

                  sx={{ color: COLORS.primary, bgcolor: COLORS.primarySoft, fontWeight: 700 }}

                >

                  CALL

                </Button>

                <IconButton

                  size="small"

                  onClick={() => openWhatsAppDrawer(viewLead)}

                  sx={{ color: '#16A34A', bgcolor: '#DCFCE7' }}

                >

                  <WhatsAppIcon sx={{ fontSize: 16 }} />

                </IconButton>

                <Button

                  size="small"

                  variant="contained"

                  startIcon={<AutoAwesomeIcon sx={{ fontSize: 14, color: '#FDE047' }} />}

                  onClick={() => openAICopilot(viewLead)}

                  sx={{

                    background: 'linear-gradient(135deg, #1E1B4B 0%, #4338CA 100%)',

                    color: '#FFFFFF',

                    fontWeight: 700,

                    fontSize: '0.74rem',

                    textTransform: 'none',

                    borderRadius: '6px',

                    px: 1.5,

                  }}

                >

                  AI Copilot Insights

                </Button>



                <Button

                  size="small"

                  variant="contained"

                  startIcon={<DescriptionIcon sx={{ fontSize: 15 }} />}

                  onClick={() => {

                    setViewModalOpen(false);

                    handleOpenCreateQuotation(viewLead);

                  }}

                  sx={{

                    borderRadius: '6px',

                    bgcolor: '#D97706',

                    color: '#FFFFFF',

                    fontSize: '0.75rem',

                    fontWeight: 700,

                    textTransform: 'none',

                    height: 32,

                    '&:hover': { bgcolor: '#B45309' },

                  }}

                >

                  Generate Quotation

                </Button>

              </>

            )}

          </Stack>



          <Button variant="outlined" onClick={() => setViewModalOpen(false)} sx={outlinedButtonSx}>

            Close

          </Button>

        </DialogActions>

      </Dialog>



      {/* ================= ASSIGN LEAD DIALOG MODAL ================= */}

      <Dialog

        open={assignDialogOpen}

        onClose={() => setAssignDialogOpen(false)}

        maxWidth="xs"

        fullWidth

        PaperProps={{ sx: { borderRadius: '12px', p: 0 } }}

      >

        <Box sx={{ p: 2, backgroundColor: COLORS.primary, color: '#FFFFFF' }}>

          <Typography sx={{ fontWeight: 800, fontSize: '0.95rem' }}>

            Assign / Reassign Lead

          </Typography>

        </Box>

        <DialogContent sx={{ p: 2.5 }}>

          <FieldLabel>Select Sales Rep or Manager</FieldLabel>

          <Select

            fullWidth

            size="small"

            value={assignedToUser}

            onChange={(e) => setAssignedToUser(e.target.value)}

            sx={controlSx}

          >

            <MenuItem value="" sx={{ fontSize: '0.8rem' }}>

              <em>Unassigned</em>

            </MenuItem>

            {usersList.map((u) => (

              <MenuItem key={u.id} value={u.id} sx={{ fontSize: '0.8rem' }}>

                {u.full_name} ({u.role_name || 'Staff'})

              </MenuItem>

            ))}

          </Select>

          <TextField fullWidth multiline minRows={2} sx={{ mt: 2 }} label="Assignment / reassignment reason (optional)" value={assignmentReason} onChange={event => setAssignmentReason(event.target.value)} inputProps={{ maxLength: 4000 }} />

        </DialogContent>

        <DialogActions sx={{ p: 2, borderTop: `1px solid ${COLORS.border}`, gap: 1 }}>

          <Button

            variant="outlined"

            onClick={() => setAssignDialogOpen(false)}

            disabled={assigning}

            sx={outlinedButtonSx}

          >

            Cancel

          </Button>

          <Button

            variant="contained"

            onClick={handleAssignSubmit}

            disabled={assigning}

            sx={primaryButtonSx}

          >

            {assigning ? 'Saving...' : 'Save Assignment'}

          </Button>

        </DialogActions>

      </Dialog>



      {/* ================= LOG FOLLOW-UP DIALOG MODAL ================= */}

      <Dialog

        open={false}

        onClose={() => setFollowupDialogOpen(false)}

        maxWidth="xs"

        fullWidth

        PaperProps={{ sx: { borderRadius: '12px', p: 0 } }}

      >

        <Box sx={{ p: 2, backgroundColor: COLORS.primary, color: '#FFFFFF' }}>

          <Typography sx={{ fontWeight: 800, fontSize: '0.95rem' }}>

            Log call or follow-up

          </Typography>

        </Box>

        <DialogContent sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 1.5 }}>

          <Box>

            <FieldLabel>Follow-up Type</FieldLabel>

            <Select

              fullWidth

              size="small"

              value={followupData.followup_type}

              onChange={(e) =>

                setFollowupData((prev) => ({ ...prev, followup_type: e.target.value }))

              }

              sx={controlSx}

            >

              <MenuItem value="Call">Call</MenuItem>

              <MenuItem value="WhatsApp">WhatsApp</MenuItem>

              <MenuItem value="Meeting">Meeting</MenuItem>

              <MenuItem value="Site Visit">Site Visit</MenuItem>

              <MenuItem value="Other">Other</MenuItem>

            </Select>

          </Box>

          <Box>

            <FieldLabel>Next Follow-up Date</FieldLabel>

            <TextField

              fullWidth

              size="small"

              InputLabelProps={{ shrink: true }}

              type="date"

              value={followupData.next_follow_up_date}

              onChange={(e) =>

                setFollowupData((prev) => ({ ...prev, next_follow_up_date: e.target.value }))

              }

              sx={dateControlSx}

            />

          </Box>



          <Box>

            <FieldLabel>Follow-up Note *</FieldLabel>

            <TextField

              fullWidth

              multiline

              minRows={2}

              size="small"

              placeholder="Enter follow-up discussion summary..."

              value={followupData.note}

              onChange={(e) => setFollowupData((prev) => ({ ...prev, note: e.target.value }))}

              sx={controlSx}

            />

          </Box>

        </DialogContent>

        <DialogActions sx={{ p: 2, borderTop: `1px solid ${COLORS.border}`, gap: 1 }}>

          <Button

            variant="outlined"

            onClick={() => setFollowupDialogOpen(false)}

            disabled={followupSaving}

            sx={outlinedButtonSx}

          >

            Cancel

          </Button>

          <Button

            variant="contained"

            onClick={handleFollowupSubmit}

            disabled={followupSaving || !followupData.note.trim()}

            sx={primaryButtonSx}

          >

            {followupSaving ? 'Saving...' : 'Save Follow-up'}

          </Button>

        </DialogActions>

      </Dialog>



      {/* ADD / EDIT LEAD DIALOG MODAL */}

      <Dialog

        open={formDialogOpen}

        onClose={handleCloseDialog}

        TransitionComponent={SlideTransition}

        maxWidth="md"

        fullWidth

        PaperProps={{ sx: { borderRadius: '14px', overflow: 'hidden' } }}

      >

        <Box

          sx={{

            display: 'flex',

            alignItems: 'center',

            justifyContent: 'space-between',

            px: 3,

            py: 2,

            backgroundColor: '#FFF1E8',
            borderBottom: '1px solid #FED7AA',

            color: '#9A3412',

          }}

        >

          <Typography sx={{ fontWeight: 800, fontSize: '0.95rem' }}>

            {selectedLead ? 'Edit Lead Details' : 'Create New Solar Lead'}

          </Typography>

          <IconButton

            size="small"

            onClick={handleCloseDialog}

            disabled={saving}

            sx={{

              color: '#9A3412',

              opacity: 0.8,

              '&:hover': { opacity: 1, backgroundColor: '#FFEDD5' },

            }}

          >

            <CloseIcon fontSize="small" />

          </IconButton>

        </Box>



        <DialogContent sx={{ p: 3, maxHeight: '75vh', overflowY: 'auto', ...customScrollbarSx }}>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>

            <Typography

              sx={{

                fontSize: '0.72rem',

                fontWeight: 800,

                color: "#111827",

                textTransform: 'uppercase',

                letterSpacing: '0.04em',

                pb: 0.5,

                borderBottom: `1px solid ${COLORS.border}`,

              }}

            >

              Customer Contact Information

            </Typography>

            <DuplicateGuard

              ref={duplicateGuard}

              data={formData}

              type="lead"

              id={selectedLead?.id}

              enabled={formDialogOpen}

              checkPhones={

                !selectedLead ||

                ['mobile_number', 'alternate_number'].some(

                  (k) => String(formData[k] || '') !== String(selectedLead[k] || '')

                )

              }

            />



            <Grid container spacing={1.5}>

              <Grid size={{ xs: 12, sm: 6 }}>

                <FieldLabel>Customer Name *</FieldLabel>

                <TextField

                  disabled={isSales && Boolean(selectedLead)}

                  fullWidth

                  size="small"

                  placeholder="e.g. Ramesh Kumar"

                  value={formData.customer_name}

                  onChange={(e) => handleFormFieldChange('customer_name', e.target.value)}

                  error={Boolean(formErrors.customer_name)}

                  helperText={formErrors.customer_name}

                  sx={controlSx}

                />

              </Grid>



              <Grid size={{ xs: 12, sm: 6 }}>

                <FieldLabel>Mobile Number *</FieldLabel>

                <TextField

                  disabled={isSales && Boolean(selectedLead)}

                  fullWidth

                  size="small"

                  placeholder="e.g. 9876543210"

                  value={formData.mobile_number}

                  onBlur={() => duplicateGuard.current?.checkPhone()}

                  onChange={(e) => handleFormFieldChange('mobile_number', e.target.value)}

                  error={Boolean(formErrors.mobile_number)}

                  helperText={formErrors.mobile_number}

                  sx={controlSx}

                />

              </Grid>



              <Grid size={{ xs: 12, sm: 6 }}>

                <FieldLabel>Alternate Number</FieldLabel>

                <TextField

                  disabled={isSales && Boolean(selectedLead)}

                  fullWidth

                  size="small"

                  placeholder="e.g. 9876543211"

                  value={formData.alternate_number}

                  onBlur={() => duplicateGuard.current?.checkPhone()}

                  onChange={(e) => handleFormFieldChange('alternate_number', e.target.value)}

                  sx={controlSx}

                />

              </Grid>



              <Grid size={{ xs: 12, sm: 6 }}>

                <FieldLabel>Email Address</FieldLabel>

                <TextField

                  disabled={isSales && Boolean(selectedLead)}

                  fullWidth

                  size="small"

                  placeholder="e.g. ramesh@example.com"

                  value={formData.email}

                  onChange={(e) => handleFormFieldChange('email', e.target.value)}

                  error={Boolean(formErrors.email)}

                  helperText={formErrors.email}

                  sx={controlSx}

                />

              </Grid>



              <Grid size={{ xs: 12, sm: 6 }}>

                <FieldLabel>State</FieldLabel>

                <Select

                  disabled={isSales && Boolean(selectedLead)}

                  fullWidth

                  displayEmpty

                  size="small"

                  value={formData.state || ''}

                  onChange={handleStateChange}

                  sx={controlSx}

                >

                  <MenuItem value="">

                    <em>Select State</em>

                  </MenuItem>

                  {indianStates.map((s) => (

                    <MenuItem key={s.isoCode} value={s.name} sx={{ fontSize: '0.78rem' }}>

                      {s.name}

                    </MenuItem>

                  ))}

                </Select>

              </Grid>



              <Grid size={{ xs: 12, sm: 6 }}>

                <FieldLabel>City</FieldLabel>

                <Select

                  disabled={isSales && Boolean(selectedLead)}

                  fullWidth

                  displayEmpty

                  size="small"

                  value={formData.city || ''}

                  onChange={handleCityChange}

                  sx={controlSx}

                >

                  <MenuItem value="">

                    <em>Select City</em>

                  </MenuItem>

                  {cityOptions.map((c) => (

                    <MenuItem key={c.name} value={c.name} sx={{ fontSize: '0.78rem' }}>

                      {c.name}

                    </MenuItem>

                  ))}

                </Select>

              </Grid>



              <Grid size={{ xs: 12, sm: 8 }}>

                <FieldLabel>Full Address</FieldLabel>

                <TextField

                  disabled={isSales && Boolean(selectedLead)}

                  fullWidth

                  size="small"

                  placeholder="e.g. 124, Sunrise Enclave, Sector 5"

                  value={formData.address}

                  onChange={(e) => handleFormFieldChange('address', e.target.value)}

                  sx={controlSx}

                />

              </Grid>



              <Grid size={{ xs: 12, sm: 4 }}>

                <FieldLabel>Pincode</FieldLabel>

                <TextField

                  disabled={isSales && Boolean(selectedLead)}

                  fullWidth

                  size="small"

                  placeholder="e.g. 302021"

                  value={formData.pincode}

                  onChange={(e) =>

                    handleFormFieldChange('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))

                  }

                  sx={controlSx}

                />

              </Grid>

            </Grid>



            {/* ================= DYNAMIC CUSTOM FIELDS SECTION ================= */}

            {customFields.length > 0 && !(isSales && selectedLead) && (

              <>

                <Typography

                  sx={{

                    fontSize: '0.72rem',

                    fontWeight: 800,

                    color: "#111827",

                    textTransform: 'uppercase',

                    letterSpacing: '0.04em',

                    pb: 0.5,

                    borderBottom: `1px solid ${COLORS.border}`,

                    mt: 2,

                    mb: 1.5,

                  }}

                >

                  Custom Fields (Configured from Settings)

                </Typography>

                <Grid container spacing={1.5} sx={{ mb: 1.5 }}>

                  {customFields.map((field) => (

                    <Grid size={{ xs: 12, sm: 6 }} key={field.id}>

                      <FieldLabel>

                        {field.field_name}

                        {field.is_required ? ' *' : ''}

                      </FieldLabel>

                      {field.field_type === 'dropdown' ? (

                        <FormControl

                          fullWidth

                          size="small"

                          error={Boolean(formErrors[`cf_${field.id}`])}

                        >

                          <Select

                            value={formData.custom_fields?.[field.id] || ''}

                            onChange={(e) =>

                              setFormData((prev) => ({

                                ...prev,

                                custom_fields: {

                                  ...prev.custom_fields,

                                  [field.id]: e.target.value,

                                },

                              }))

                            }

                            displayEmpty

                            sx={controlSx}

                          >

                            <MenuItem value="" disabled>

                              Select {field.field_name}

                            </MenuItem>

                            {(Array.isArray(field.options)

                              ? field.options

                              : (field.options || '').split(',')

                            ).map((opt, idx) => {

                              const val = typeof opt === 'string' ? opt.trim() : String(opt);

                              return val ? (

                                <MenuItem key={idx} value={val}>

                                  {val}

                                </MenuItem>

                              ) : null;

                            })}

                          </Select>

                          {formErrors[`cf_${field.id}`] && (

                            <FormHelperText error>{formErrors[`cf_${field.id}`]}</FormHelperText>

                          )}

                        </FormControl>

                      ) : (

                        <TextField

                          fullWidth

                          size="small"

                          type={

                            field.field_type === 'number'

                              ? 'number'

                              : field.field_type === 'date'

                                ? 'date'

                                : 'text'

                          }

                          placeholder={`Enter ${field.field_name}`}

                          value={formData.custom_fields?.[field.id] || ''}

                          onChange={(e) =>

                            setFormData((prev) => ({

                              ...prev,

                              custom_fields: { ...prev.custom_fields, [field.id]: e.target.value },

                            }))

                          }

                          slotProps={

                            field.field_type === 'date'

                              ? { inputLabel: { shrink: true } }

                              : undefined

                          }

                          InputLabelProps={

                            field.field_type === 'date' ? { shrink: true } : undefined

                          }

                          error={Boolean(formErrors[`cf_${field.id}`])}

                          helperText={formErrors[`cf_${field.id}`]}

                          sx={field.field_type === 'date' ? dateControlSx : controlSx}

                        />

                      )}

                    </Grid>

                  ))}

                </Grid>

              </>

            )}



            <Typography

              sx={{

                fontSize: '0.72rem',

                fontWeight: 800,

                color: "#111827",

                textTransform: 'uppercase',

                letterSpacing: '0.04em',

                pb: 0.5,

                borderBottom: `1px solid ${COLORS.border}`,

                mt: 1,

              }}

            >

              Solar System Specifications &amp; Assignment

            </Typography>



            <Grid container spacing={1.5}>

              <Grid size={{ xs: 12 }}>

                <Paper

                  elevation={0}

                  sx={{

                    p: 2,

                    borderRadius: '10px',

                    backgroundColor: '#F8FAFC',

                    border: `1px solid ${COLORS.border}`,

                  }}

                >

                  <Box

                    sx={{

                      display: 'flex',

                      justifyContent: 'space-between',

                      alignItems: 'center',

                      mb: 1,

                    }}

                  >

                    <Typography

                      sx={{ fontSize: '0.78rem', fontWeight: 700, color: "#111827" }}

                    >

                      Required Solar Capacity (kW)

                    </Typography>

                    <Chip

                      label={

                        formData.required_kw

                          ? `${formData.required_kw} kW System`

                          : 'Specify Capacity'

                      }

                      size="small"

                      sx={{

                        fontWeight: 800,

                        backgroundColor: COLORS.secondarySoft,

                        color: COLORS.secondaryDark,

                        fontSize: '0.75rem',

                      }}

                    />

                  </Box>

                  <Grid container spacing={2} alignItems="center">

                    <Grid size={{ xs: 9 }}>

                      <Slider

                        value={Number(formData.required_kw) || 0}

                        min={0}

                        max={100}

                        step={1}

                        onChange={(e, val) =>

                          handleFormFieldChange('required_kw', val > 0 ? String(val) : '')

                        }

                        sx={{

                          color: COLORS.primary,

                          '& .MuiSlider-thumb': {

                            backgroundColor: COLORS.secondary,

                            border: '2px solid #FFFFFF',

                          },

                        }}

                      />

                    </Grid>

                    <Grid size={{ xs: 3 }}>

                      <TextField

                        size="small"

                        type="number"

                        placeholder="e.g. 5.0"

                        value={formData.required_kw}

                        onChange={(e) => handleFormFieldChange('required_kw', e.target.value)}

                        InputProps={{

                          endAdornment: <InputAdornment position="end">kW</InputAdornment>,

                        }}

                        sx={controlSx}

                      />

                    </Grid>

                  </Grid>

                </Paper>

              </Grid>



              <Grid size={{ xs: 12, sm: 4 }}>

                <FieldLabel>Requirement Type</FieldLabel>

                <Select

                  disabled={isSales && Boolean(selectedLead)}

                  fullWidth

                  size="small"

                  value={formData.solar_requirement}

                  onChange={(e) => handleFormFieldChange('solar_requirement', e.target.value)}

                  sx={controlSx}

                >

                  {SOLAR_REQUIREMENT_OPTIONS.map((s) => (

                    <MenuItem key={s} value={s} sx={{ fontSize: '0.78rem' }}>

                      {s}

                    </MenuItem>

                  ))}

                </Select>

              </Grid>



              <Grid size={{ xs: 12, sm: 4 }}>

                <FieldLabel>Lead Source</FieldLabel>

                <Select

                  disabled={isSales && Boolean(selectedLead)}

                  fullWidth

                  size="small"

                  value={formData.lead_source}

                  onChange={(e) => handleFormFieldChange('lead_source', e.target.value)}

                  sx={controlSx}

                >

                  {dynamicSources.map((s) => (

                    <MenuItem key={s} value={s} sx={{ fontSize: '0.78rem' }}>

                      {s}

                    </MenuItem>

                  ))}

                </Select>

              </Grid>



              <Grid size={{ xs: 12, sm: 4 }}>

                <FieldLabel>Priority Level</FieldLabel>

                <Select

                  fullWidth

                  size="small"

                  value={formData.priority}

                  onChange={(e) => handleFormFieldChange('priority', e.target.value)}

                  sx={controlSx}

                >

                  {PRIORITY_OPTIONS.map((p) => (

                    <MenuItem key={p} value={p} sx={{ fontSize: '0.78rem' }}>

                      {p}

                    </MenuItem>

                  ))}

                </Select>

              </Grid>



              {!isSales && (

                <Grid size={{ xs: 12, sm: 6 }}>

                  <FieldLabel>

                    {Number(user?.role_id) === 2

                      ? 'Assign team salesperson *'

                      : 'Assign Sales Rep / Manager'}

                  </FieldLabel>

                  <Select

                    fullWidth

                    displayEmpty

                    size="small"

                    value={formData.assigned_to || ''}

                    onChange={(e) => handleFormFieldChange('assigned_to', e.target.value)}

                    sx={controlSx}

                  >

                    <MenuItem

                      disabled={Number(user?.role_id) === 2}

                      value=""

                      sx={{ fontSize: '0.78rem' }}

                    >

                      <em>

                        {Number(user?.role_id) === 2 ? 'Select team salesperson' : 'Unassigned'}

                      </em>

                    </MenuItem>

                    {usersList.map((u) => (

                      <MenuItem key={u.id} value={u.id} sx={{ fontSize: '0.78rem' }}>

                        {u.full_name} ({u.role_name || 'Staff'})

                      </MenuItem>

                    ))}

                  </Select>

                </Grid>

              )}



              <Grid size={{ xs: 12, sm: 6 }}>

                <FieldLabel>Pipeline Status</FieldLabel>

                <Select

                  disabled={isSales}

                  fullWidth

                  size="small"

                  value={formData.status}

                  onChange={(e) => handleFormFieldChange('status', e.target.value)}

                  sx={controlSx}

                >

                  {dynamicStatuses.map((s) => (

                    <MenuItem key={s} value={s} sx={{ fontSize: '0.78rem' }}>

                      {s}

                    </MenuItem>

                  ))}

                </Select>

              </Grid>



              <Grid size={{ xs: 12, sm: 6 }}>

                <FieldLabel>Deal / Quotation Amount (₹)</FieldLabel>

                <TextField

                  fullWidth

                  size="small"

                  type="number"

                  placeholder="e.g. 250000"

                  value={formData.quotation_amount || ''}

                  onChange={(e) => handleFormFieldChange('quotation_amount', e.target.value)}

                  InputProps={{

                    startAdornment: <InputAdornment position="start">₹</InputAdornment>,

                  }}

                  sx={controlSx}

                />

              </Grid>

              <Grid size={{ xs: 12, sm: 6 }}>

                <FieldLabel>Next action *</FieldLabel>

                <TextField

                  fullWidth

                  size="small"

                  placeholder="e.g. Share quotation over WhatsApp & follow up"

                  value={formData.next_action || ''}

                  onChange={(e) => handleFormFieldChange('next_action', e.target.value)}

                  slotProps={{ htmlInput: { maxLength: 255 } }}

                />

              </Grid>

              <Grid size={{ xs: 12, sm: 6 }}>

                <FieldLabel>Exact follow-up time *</FieldLabel>

                <TextField

                  fullWidth

                  size="small"

                  type="time"

                  value={formData.next_follow_up_time || ''}

                  onChange={(e) => handleFormFieldChange('next_follow_up_time', e.target.value)}

                  helperText="Use your company's configured scheduling timezone."

                />

              </Grid>

              <Grid size={{ xs: 12, sm: 6 }}>

                <FieldLabel>Next follow-up date *</FieldLabel>

                <TextField

                  fullWidth

                  size="small"

                  type="date"

                  value={formData.next_follow_up_date || ''}

                  onChange={(e) => handleFormFieldChange('next_follow_up_date', e.target.value)}

                />

              </Grid>



              <Grid size={{ xs: 12 }}>

                <FieldLabel>Remark / Initial Notes</FieldLabel>

                <TextField

                  fullWidth

                  size="small"

                  multiline

                  minRows={2}

                  placeholder="e.g. Customer interested in 5kW residential rooftop solar"

                  value={formData.remark}

                  onChange={(e) => handleFormFieldChange('remark', e.target.value)}

                  sx={controlSx}

                />

              </Grid>

            </Grid>



            <Typography

              sx={{

                fontSize: '0.72rem',

                fontWeight: 800,

                color: "#111827",

                textTransform: 'uppercase',

                letterSpacing: '0.04em',

                pb: 0.5,

                borderBottom: `1px solid ${COLORS.border}`,

                mt: 1,

              }}

            >

              Client Milestones &amp; Events (Birthdays &amp; Anniversaries)

            </Typography>



            <Grid container spacing={1.5}>

              <Grid size={{ xs: 12, sm: 6 }}>

                <FieldLabel>Date of Birth</FieldLabel>

                <TextField

                  disabled={isSales && Boolean(selectedLead)}

                  fullWidth

                  size="small"

                  type="date"

                  value={formData.dob || ''}

                  onChange={(e) => handleFormFieldChange('dob', e.target.value)}

                  InputLabelProps={{ shrink: true }}

                  sx={dateControlSx}

                />

              </Grid>

              <Grid size={{ xs: 12, sm: 6 }}>

                <FieldLabel>Wedding / Anniversary Date</FieldLabel>

                <TextField

                  disabled={isSales && Boolean(selectedLead)}

                  fullWidth

                  size="small"

                  type="date"

                  value={formData.anniversary_date || ''}

                  onChange={(e) => handleFormFieldChange('anniversary_date', e.target.value)}

                  InputLabelProps={{ shrink: true }}

                  sx={dateControlSx}

                />

              </Grid>

            </Grid>

          </Box>

        </DialogContent>



        <DialogActions sx={{ p: 2.5, borderTop: `1px solid ${COLORS.border}`, gap: 1 }}>

          <Button

            variant="outlined"

            onClick={handleCloseDialog}

            disabled={saving}

            sx={outlinedButtonSx}

          >

            Cancel

          </Button>

          <Button

            variant="contained"

            onClick={handleFormSubmit}

            disabled={saving}

            startIcon={

              saving ? (

                <CircularProgress size={14} color="inherit" />

              ) : (

                <AddIcon sx={{ fontSize: 16 }} />

              )

            }

            sx={primaryButtonSx}

          >

            {selectedLead ? 'Save Changes' : 'Create Lead'}

          </Button>

        </DialogActions>

      </Dialog>



      {/* DELETE CONFIRMATION DIALOG */}

      <Dialog

        open={deleteDialogOpen}

        onClose={() => setDeleteDialogOpen(false)}

        PaperProps={{ sx: { borderRadius: '12px', p: 1, maxWidth: 360 } }}

      >

        <Box sx={{ p: 2, textAlign: 'center' }}>

          <Typography sx={{ fontWeight: 800, fontSize: '1rem', color: "#111827", mb: 1 }}>

            Delete lead?

          </Typography>

          <Typography sx={{ fontSize: '0.8rem', color: "#111827", mb: 2 }}>

            Permanently delete this lead and its history: <strong>{activeLead?.customer_name}</strong>?

          </Typography>

          <Stack direction="row" spacing={1} justifyContent="center">

            <Button

              variant="outlined"

              onClick={() => setDeleteDialogOpen(false)}

              sx={outlinedButtonSx}

            >

              Cancel

            </Button>

            <Button

              variant="contained"

              onClick={handleDeleteConfirm}

              disabled={deleting}

              sx={{ ...primaryButtonSx, bgcolor: COLORS.danger, '&:hover': { bgcolor: '#B91C1C' } }}

            >

              {deleting ? 'Deleting...' : 'Yes, Delete'}

            </Button>

          </Stack>

        </Box>

      </Dialog>



      {/* ================= ALL REMARKS & FOLLOW-UP HISTORY MODAL (LIFO) ================= */}

<Dialog open={remarksModalOpen} onClose={()=>setRemarksModalOpen(false)} fullWidth maxWidth="md"><DialogTitle>{remarksModalLead?.customer_name}</DialogTitle><DialogContent sx={{p:{xs:2,sm:3}}}>{remarksModalLead&&<LeadActivityPanel leadId={remarksModalLead.id}/>}</DialogContent><DialogActions><Button variant="outlined" onClick={()=>setRemarksModalOpen(false)}>Close</Button></DialogActions></Dialog>



      {/* SURVEY & WHATSAPP MODALS */}

      {surveyLead && (

        <ScheduleSurveyModal

          open={scheduleSurveyOpen}

          onClose={() => setScheduleSurveyOpen(false)}

          lead={surveyLead}

          onSurveyScheduled={fetchLeadsList}

        />

      )}

      {whatsappLead && (

        <WhatsAppDrawer

          open={whatsappDrawerOpen}

          onClose={() => setWhatsappDrawerOpen(false)}

          lead={whatsappLead}

        />

      )}

      {aiCopilotLead && (

        <AICopilotModal

          open={aiCopilotOpen}

          onClose={() => setAiCopilotOpen(false)}

          lead={aiCopilotLead}

        />

      )}

      <ImportLeadsDialog

        open={importDialogOpen}

        onClose={() => setImportDialogOpen(false)}

        managerMode={Number(user?.role_id) === 2}

        teamMembers={usersList}

        onImportComplete={fetchLeadsList}

        showSnackbar={showSnackbar}

      />



      {createQuotationOpen && (

        <CreateQuotationModal

          open={createQuotationOpen}

          onClose={() => {

            setCreateQuotationOpen(false);

            setQuotationLead(null);

          }}

          leadData={quotationLead}

          onQuotationCreated={() => fetchLeadsList()}

        />

      )}



      {/* TOAST SNACKBAR */}

      <Snackbar

        open={snackbar.open}

        autoHideDuration={3500}

        onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}

        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}

      >

        <MuiAlert

          onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}

          severity={snackbar.severity}

          variant="filled"

          sx={{ width: '100%', fontWeight: 600, fontSize: '0.8rem' }}

        >

          {snackbar.message}

        </MuiAlert>

      </Snackbar>

      <LeadActionDialog

        open={followupDialogOpen}

        lead={activeLead}

        onClose={() => setFollowupDialogOpen(false)}

        onSaved={fetchLeadsList}

      />

    </Box>

  );

}

