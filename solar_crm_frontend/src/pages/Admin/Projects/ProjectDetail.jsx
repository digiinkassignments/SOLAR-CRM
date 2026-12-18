import Procurement from './tabs/Procurement';
import { uiColors } from '../../../theme/tokens';
import { portalRole, workspacePrefix } from '../../../utils/portalRoles';
import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "../../../context/AuthContext";
import {
  Box,
  Paper,
  Typography,
  Grid,
  Button,
  IconButton,
  Stack,
  Breadcrumbs,
  Skeleton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  Select,
  FormControl,
  Divider,
  Tabs,
  Tab,
  LinearProgress,
  Tooltip,
  Alert,
  Chip,
} from "@mui/material";

// Icons
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import SolarPowerIcon from "@mui/icons-material/SolarPower";
import PhoneIcon from "@mui/icons-material/Phone";
import LocationOnIcon from "@mui/icons-material/LocationOn";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import RadioButtonCheckedIcon from "@mui/icons-material/RadioButtonChecked";
import RadioButtonUncheckedIcon from "@mui/icons-material/RadioButtonUnchecked";
import EditIcon from "@mui/icons-material/Edit";
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";
import CloseIcon from "@mui/icons-material/Close";
import ErrorOutlineOutlinedIcon from "@mui/icons-material/ErrorOutlineOutlined";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import ChecklistIcon from "@mui/icons-material/Checklist";
import ConstructionIcon from "@mui/icons-material/Construction";
import ElectricBoltIcon from "@mui/icons-material/ElectricBolt";
import FactCheckIcon from "@mui/icons-material/FactCheck";
import HandshakeIcon from "@mui/icons-material/Handshake";
import VerifiedIcon from "@mui/icons-material/Verified";
import DeleteIcon from "@mui/icons-material/Delete";

import ProjectWorkspace from "./ProjectWorkspace";
import toast from "react-hot-toast";
import api from "../../../utils/api";
import PreInstallInspection from "./tabs/PreInstallInspection";
import InstallationProgress from "./tabs/InstallationProgress";
import Commissioning from "./tabs/Commissioning";
import FinalInspection from "./tabs/FinalInspection";
import CustomerHandover from "./tabs/CustomerHandover";
import WarrantyAMC from "./tabs/WarrantyAMC";
import {
  STAGES,
  STAGE_CONFIG,
  getStageIndex,
  getProgressPercent,
  getStageConfig,
} from "../../../utils/projectStages";

// Theme constants
const COLORS = {
  primary: uiColors.primary,
  primaryHover: "#020617",
  secondary: "#F59E0B",
  background: "#F8FAFC",
  card: "#FFFFFF",
  border: "#E2E8F0",
  textPrimary: "#111827",
  textSecondary: "#475569",
  textMuted: "#94A3B8",
};

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const roleName = (user?.role_name || user?.role || "").toLowerCase();
  const isManager = Number(user?.role_id) === 2 || roleName.includes("manager");
  const isEngineer = Number(user?.role_id) === 4 || roleName.includes("engineer");
  const isApplicationManager = portalRole(user) === 'application-manager';
  const canEdit = isApplicationManager || [1, 2, 4].includes(Number(user?.role_id));
  const canDelete = [1,2].includes(Number(user?.role_id));
  const projectPrefix = isEngineer ? "/engineer" : workspacePrefix(user);
  const projectBasePath = `${projectPrefix}/projects`;
  const dashboardPath = `${projectPrefix}/dashboard`;

  // Project Data State
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Tab State: 0=Overview, 1=History, 2=Pre-Install, 3=Install, 4=Commissioning, 5=FinalInspection, 6=Handover, 7=Warranty
  const [activeTab, setActiveTab] = useState(0);

  // Change Stage Dialog State
  const [stageDialogOpen, setStageDialogOpen] = useState(false);
  const [nextStage, setNextStage] = useState("");
  const [stageNotes, setStageNotes] = useState("");
  const [updatingStage, setUpdatingStage] = useState(false);

  // Edit Project Dialog State
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [updatingProject, setUpdatingProject] = useState(false);
  const [editFormData, setEditFormData] = useState({
    customer_name: "",
    customer_phone: "",
    system_capacity_kw: "",
    panel_count: "",
    inverter_kw: "",
    customer_address: "",
    city: "",
    state: "",
    pincode: "",
    installation_start_date: "",
    installation_end_date: "",
    completion_date: "",
    notes: "",
    total_cost: "",
    amount_received: "",
    payment_status: "Pending",
  });

  // Delete Project Dialog State
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Fetch Project Details from GET /api/projects/:id
  const fetchProjectDetails = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/projects/${id}`);
      if (res.data?.success && res.data.data) {
        const pData = res.data.data;
        setProject(pData);
        // Use the canonical project URL; access control remains the API responsibility.
        if (pData.project_uuid && id !== pData.project_uuid) {
          navigate(`${projectBasePath}/${pData.project_uuid}`, { replace: true });
        }
      } else {
        setError("Project not found.");
      }
    } catch (err) {
      console.error("fetchProjectDetails error:", err);
      setError(err.response?.data?.message || "Failed to load project details.");
    } finally {
      setLoading(false);
    }
  }, [id, navigate, projectBasePath]);

  useEffect(() => {
    fetchProjectDetails();
  }, [fetchProjectDetails]);

  useEffect(()=>{window.addEventListener('project-details-changed',fetchProjectDetails);return()=>window.removeEventListener('project-details-changed',fetchProjectDetails);},[fetchProjectDetails]);

  // Current stage index in 10-stage lifecycle
  const currentStageIndex = project ? getStageIndex(project.stage) : 0;
  const progressPct = project ? getProgressPercent(project.stage) : 10;
  const stageConfig = project ? getStageConfig(project.stage) : getStageConfig("Order Closed");

  // Open Stage Change Dialog
  const handleOpenStageDialog = () => {
    const nextIdx = currentStageIndex + 1;
    const defaultNext = nextIdx < STAGES.length ? STAGES[nextIdx] : project.stage;
    setNextStage(['Warranty Period'].includes(defaultNext)
      ? (['Warranty Period'].includes(project.stage) ? '' : project.stage)
      : defaultNext);
    setStageNotes("");
    setStageDialogOpen(true);
  };

  // Quick 1-Click Advance to Next Stage
  const handleQuickAdvance = async (targetStage) => {
    if (!targetStage || updatingStage || !canEdit) return;
    setUpdatingStage(true);
    try {
      const res = await api.put(`/projects/${project?.id || id}/stage`, {
        stage: targetStage,
        notes: `Quick advanced to ${targetStage}`,
      });
      if (res.data?.success) {
        toast.success(`Project moved to: ${targetStage}`);
        fetchProjectDetails();
      }
    } catch (err) {
      console.error("Quick advance error:", err);
      toast.error(err.response?.data?.message || "Failed to update stage.");
    } finally {
      setUpdatingStage(false);
    }
  };

  // Submit Stage Change
  const handleSubmitStageChange = async (e) => {
    e.preventDefault();
    if (updatingStage || !canEdit) return;
    if (!nextStage) {
      toast.error("Please select a stage.");
      return;
    }
    setUpdatingStage(true);
    try {
      const res = await api.put(`/projects/${project?.id || id}/stage`, {
        stage: nextStage,
        notes: stageNotes.trim() || undefined,
      });
      if (res.data?.success) {
        toast.success(`Project moved to: ${nextStage}`);
        setStageDialogOpen(false);
        fetchProjectDetails();
      }
    } catch (err) {
      console.error("Update stage error:", err);
      toast.error(err.response?.data?.message || "Failed to update stage.");
    } finally {
      setUpdatingStage(false);
    }
  };

  // Open Edit Dialog
  const handleOpenEditDialog = () => {
    if (!project) return;
    setEditFormData({
      customer_name: project.customer_name || "",
      customer_phone: project.customer_phone || "",
      system_capacity_kw: project.system_capacity_kw || "",
      panel_count: project.panel_count || "",
      inverter_kw: project.inverter_kw || "",
      customer_address: project.customer_address || "",
      city: project.city || "",
      state: project.state || "",
      pincode: project.pincode || "",
      installation_start_date: project.installation_start_date
        ? project.installation_start_date.slice(0, 10)
        : "",
      installation_end_date: project.installation_end_date
        ? project.installation_end_date.slice(0, 10)
        : "",
      completion_date: project.completion_date
        ? project.completion_date.slice(0, 10)
        : "",
      notes: project.notes || "",
      total_cost: project.total_cost != null ? String(project.total_cost) : "",
      amount_received: project.amount_received != null ? String(project.amount_received) : "",
      payment_status: project.payment_status || "Pending",
      subsidy_applicable: Number(project.subsidy_applicable ?? 1),
    });
    setEditDialogOpen(true);
  };

  // Submit Edit Project
  const handleSubmitEdit = async (e) => {
    e.preventDefault();
    if (updatingProject || !canEdit) return;
    if (!editFormData.customer_name.trim() || !editFormData.customer_phone.trim() || !Number.isFinite(Number(editFormData.system_capacity_kw)) || Number(editFormData.system_capacity_kw) <= 0) {
      toast.error("Enter a customer name, phone and a system capacity greater than zero."); return;
    }
    if (Number(editFormData.total_cost) < 0 || Number(editFormData.amount_received) < 0) {
      toast.error("Payment amounts cannot be negative."); return;
    }
    setUpdatingProject(true);
    try {
      const res = await api.put(`/projects/${project?.id || id}`, {
        ...Object.fromEntries(Object.entries(editFormData).filter(([key]) => key !== "subsidy_applicable" || Number(user?.role_id) === 1)),
        installation_start_date: editFormData.installation_start_date || null,
        installation_end_date: editFormData.installation_end_date || null,
        completion_date: editFormData.completion_date || null,
      });
      if (res.data?.success) {
        toast.success("Project information updated successfully!");
        setEditDialogOpen(false);
        fetchProjectDetails();
      }
    } catch (err) {
      console.error("Update project error:", err);
      toast.error(err.response?.data?.message || "Failed to update project.");
    } finally {
      setUpdatingProject(false);
    }
  };

  // Confirm Delete Handler
  const handleConfirmDelete = async () => {
    if (!project || deleting || !canDelete) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/projects/${project.id}`);
      if (res.data?.success) {
        toast.success(res.data.message || "Project deleted successfully!");
        setDeleteConfirmOpen(false);
        navigate(projectBasePath);
      } else {
        toast.error(res.data?.message || "Failed to delete project");
      }
    } catch (err) {
      console.error("Delete project error:", err);
      toast.error(err.response?.data?.message || "Failed to delete project");
    } finally {
      setDeleting(false);
    }
  };

  const renderStageBadge = (stageName) => <Chip size="small" label={stageName} />;

  const formatDate = (dateVal) => {
    if (!dateVal) return "—";
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return "—";
      return d.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    } catch {
      return "—";
    }
  };

  const formatDateTime = (dateVal) => {
    if (!dateVal) return "—";
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return "—";
      return d.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "—";
    }
  };

  // ── LOADING STATE ──
  if (loading) {
    return (
      <Box sx={{ p: 3, backgroundColor: COLORS.background, minHeight: "100vh" }}>
        <Skeleton variant="text" width={240} height={28} sx={{ mb: 2 }} />
        <Skeleton variant="rounded" height={90} sx={{ borderRadius: "14px", mb: 3 }} />
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 7 }}>
            <Skeleton variant="rounded" height={400} sx={{ borderRadius: "14px" }} />
          </Grid>
          <Grid size={{ xs: 12, md: 5 }}>
            <Skeleton variant="rounded" height={400} sx={{ borderRadius: "14px" }} />
          </Grid>
        </Grid>
      </Box>
    );
  }

  // ── ERROR STATE ──
  if (error || !project) {
    return (
      <Box
        sx={{
          p: 4,
          backgroundColor: COLORS.background,
          minHeight: "100vh",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Paper
          elevation={0}
          sx={{
            p: 5,
            borderRadius: "16px",
            border: `1px solid ${COLORS.border}`,
            textAlign: "center",
            maxWidth: 440,
            backgroundColor: COLORS.card,
          }}
        >
          <ErrorOutlineOutlinedIcon sx={{ fontSize: 56, color: "#DC2626", mb: 1.5 }} />
          <Typography variant="h6" sx={{ fontWeight: 800, color: "#111827", mb: 1 }}>
            Project Not Found
          </Typography>
          <Typography variant="body2" sx={{ color: "#111827", mb: 3 }}>
            {error || "The project you are looking for does not exist or may have been removed."}
          </Typography>
          <Button
            variant="contained"
            startIcon={<ArrowBackIcon />}
            onClick={() => navigate(projectBasePath)}
            sx={{
              backgroundColor: COLORS.primary,
              textTransform: "none",
              fontWeight: 700,
              borderRadius: "8px",
              px: 3,
            }}
          >
            Back to Projects
          </Button>
        </Paper>
      </Box>
    );
  }

  return (
    <ProjectWorkspace>
      <Box sx={{ width: "100%", maxWidth: "100%", mx: "auto" }}>
        {/* SECTION 1 — HEADER & BREADCRUMBS */}
        <Stack direction="row"   sx={{alignItems: "center", gap: 1.5,  mb: 1.5 }}>
          <IconButton
            size="small"
            aria-label="Back to projects"
            onClick={() => navigate(projectBasePath)}
            sx={{
              width: 34,
              height: 34,
              borderRadius: "8px",
              border: `1px solid ${COLORS.border}`,
              backgroundColor: COLORS.card,
              color: COLORS.textPrimary,
              "&:hover": { backgroundColor: "#F8FAFC" },
            }}
          >
            <ArrowBackIcon sx={{ fontSize: 18 }} />
          </IconButton>

          <Breadcrumbs
            separator={
              <NavigateNextRoundedIcon
                sx={{ fontSize: "0.8rem", color: COLORS.textMuted }}
              />
            }
          >
            <Stack
              direction="row"


              sx={{alignItems: "center", gap: 0.5,  cursor: "pointer" }}
              onClick={() => navigate(dashboardPath)}
            >
              <HomeOutlinedIcon
                sx={{ fontSize: "0.85rem", color: COLORS.textMuted }}
              />
              <Typography
                sx={{
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  color: "#111827",
                  "&:hover": { color: "#111827" },
                }}
              >
                Dashboard
              </Typography>
            </Stack>

            <Typography
              sx={{
                fontSize: "0.75rem",
                fontWeight: 600,
                color: "#111827",
                cursor: "pointer",
                "&:hover": { color: "#111827" },
              }}
              onClick={() => navigate(projectBasePath)}
            >
              Projects
            </Typography>

            <Typography
              sx={{
                fontSize: "0.75rem",
                fontWeight: 700,
                color: "#111827",
              }}
            >
              {project.project_number}
            </Typography>
          </Breadcrumbs>
        </Stack>

        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, mb: 3, borderRadius: 3, boxShadow: "none" }}>
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 2, flexWrap: "wrap" }}>
            <Box sx={{ flex: "1 1 240px", minWidth: 0 }}>
              <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 700 }}>{project.project_number}</Typography>
              <Typography component="h1" variant="h4" sx={{ fontSize: { xs: 24, sm: 30 }, fontWeight: 700, mt: 0.5 }}>{project.customer_name}</Typography>
              <Typography color="text.secondary" sx={{ mt: 0.75 }}>{[project.customer_address, project.city, project.state].filter(Boolean).join(", ") || "Site address not added"}</Typography>
            </Box>
            <Stack direction="row"  sx={{gap: 1,  flexWrap: "wrap" }}>
              {canEdit && <Button variant="outlined" startIcon={<EditIcon />} onClick={handleOpenEditDialog}>Edit details</Button>}
              {canEdit && <Button variant="contained" startIcon={<SwapHorizIcon />} onClick={handleOpenStageDialog}>Change stage</Button>}
              {canDelete && <Tooltip title="Delete project"><IconButton aria-label="Delete project" color="error" onClick={() => setDeleteConfirmOpen(true)}><DeleteIcon /></IconButton></Tooltip>}
            </Stack>
          </Box>
          <Box sx={{ mt: 3, pt: 2, borderTop: "1px solid", borderColor: "divider", display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", xl: "2fr 1fr 1fr 1fr" }, gap: 2 }}>
            <Box><Typography variant="caption">Current milestone</Typography><Typography  sx={{fontWeight: 700,  mt: 0.5 }}>{getStageConfig(project.stage).label}</Typography><LinearProgress variant="determinate" value={progressPct} aria-label="Project workflow progress" sx={{ mt: 1, maxWidth: 260, bgcolor: "#F1F5F9", "& .MuiLinearProgress-bar": { bgcolor: "#F59E0B" } }} /></Box>
            <Box><Typography variant="caption">System size</Typography><Typography  sx={{fontWeight: 700,  mt: 0.5 }}>{Number(project.system_capacity_kw || 0).toFixed(2)} kW</Typography></Box>
            <Box><Typography variant="caption">Project owner</Typography><Typography  sx={{fontWeight: 600,  mt: 0.5 }}>{project.assigned_to_name || "Unassigned"}</Typography></Box>
            <Box><Typography variant="caption">Last stage update</Typography><Typography variant="body2" sx={{ mt: 0.5 }}>{formatDate(project.stage_updated_at || project.updated_at)}</Typography></Box>
          </Box>
          {Number(project.total_cost) > 0 && <Box sx={{ mt: 2.5, p: 2, bgcolor: "#F8FAFC", borderRadius: 2, display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" }, gap: 2 }}>
            {[["Contract value", Number(project.total_cost)], ["Amount received", Number(project.amount_received || 0)], ["Balance due", Math.max(0, Number(project.total_cost) - Number(project.amount_received || 0))]].map(([label, amount]) => <Box key={label}><Typography variant="caption">{label}</Typography><Typography sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", mt: 0.25 }}>{"\u20B9"}{amount.toLocaleString("en-IN")}</Typography></Box>)}
          </Box>}
          <Box sx={{mt:2,p:2,border:'1px solid #E2E8F0',borderRadius:2}}><Typography variant="caption">Material cost ? issued stock (FIFO / selected lots)</Typography><Typography sx={{fontWeight:800}}>Rs. {Number(project.material_cost||0).toLocaleString('en-IN')}</Typography><Typography variant="caption" color="text.secondary">{project.material_issue_count||0} stock issues. Cost only; customer contract value stays unchanged.</Typography></Box>
          {Number(project.subsidy_applicable) === 0 && <Alert severity="info" sx={{ mt: 2 }}>Subsidy: Not applicable. After handover, this project enters Warranty Period directly.</Alert>}
          {Boolean(project.subsidy_legacy_manual) && <Alert severity="warning" sx={{ mt: 2 }}>Received (legacy, manual): this historical subsidy entry needs review in the Subsidy Tracker.</Alert>}
          {Number(project.subsidy_applicable) !== 0 && project.subsidy_tracker && <Box sx={{ mt: 2, p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
              <Typography sx={{ fontWeight: 700 }}>Subsidy Tracker <Chip size="small" label="Automatic · Read-only here" /></Typography>
              <Button size="small" onClick={() => navigate(`${projectPrefix}/subsidies/${project.lead_id || `project-${project.id}`}`)}>Open tracker</Button>
            </Stack>
            <Typography variant="body2" sx={{ mt: 1 }}>Stage: {project.subsidy_tracker.portal_status.replaceAll('_', ' ')} · {project.subsidy_tracker.days_in_stage || 0} days</Typography>
            <Typography variant="body2" sx={{ mt: 0.5 }}>Expected: ₹{Number(project.subsidy_tracker.expected_subsidy || 0).toLocaleString('en-IN')} · Received: ₹{Number(project.subsidy_tracker.portal_status === 'subsidy_credited' ? project.subsidy_tracker.amount_received : 0).toLocaleString('en-IN')}</Typography>
            {project.subsidy_tracker.portal_status === 'subsidy_credited' && <Typography variant="body2">Credit date: {formatDate(project.subsidy_tracker.credit_date)}{project.subsidy_tracker.utr_number ? ` · UTR: ${project.subsidy_tracker.utr_number}` : ''} · Recorded by user #{project.subsidy_tracker.credited_by || 'legacy'} · {formatDate(project.subsidy_tracker.credited_at)}</Typography>}
            {Boolean(project.subsidy_claim_pending_handover) && <Alert severity="info" sx={{ mt: 1 }}>Claim submitted, handover pending.</Alert>}
            {Boolean(project.subsidy_pending_handover) && <Alert severity="info" sx={{ mt: 1 }}>Subsidy credited ₹{Number(project.subsidy_tracker.amount_received || 0).toLocaleString('en-IN')}, awaiting handover.</Alert>}
            {project.subsidy_tracker.rejection_category && <Alert severity="warning" sx={{ mt: 1 }}>Subsidy query/rejection: {project.subsidy_tracker.rejection_category}. Application Manager follow-up required.</Alert>}
            {Boolean(project.subsidy_reopened) && <Alert severity="warning" sx={{ mt: 1 }}>Subsidy application reopened. Handover and warranty dates remain unchanged.</Alert>}
          </Box>}
        </Paper>

        {/* SECTION 3 — EXECUTION TABS BAR */}
        <Paper
          elevation={0}
          sx={{
            mb: 2.5,
            p: 0,
            borderRadius: "14px",
            border: `1px solid ${COLORS.border}`,
            backgroundColor: COLORS.card,
            overflow: "hidden",
          }}
        >
          <Box sx={{ borderBottom: 1, borderColor: "divider", px: 2, pt: 0.5, backgroundColor: "#FFFFFF" }}>
            <Tabs
              value={activeTab}
              onChange={(e, val) => {setActiveTab(val);fetchProjectDetails();}}
              variant="scrollable"
              scrollButtons="auto"
              allowScrollButtonsMobile
              aria-label="Project sections"
              sx={{
                "& .MuiTab-root": {
                  textTransform: "none",
                  fontWeight: 600,
                  fontSize: "0.82rem",
                  minHeight: 48,
                  color: COLORS.textSecondary,
                  "&.Mui-selected": { color: COLORS.primary, fontWeight: 700 },
                },
                "& .MuiTabs-indicator": { backgroundColor: COLORS.primary, height: 3 },
              }}
            >
              <Tab value={0} label="Overview" iconPosition="start" />
              <Tab value={1} label="History" iconPosition="start" />
              <Tab value={2}
                label="Site Check"
                icon={<ChecklistIcon sx={{ fontSize: "1.1rem" }} />}
                iconPosition="start"
              />
              <Tab value={8} label="Procurement" iconPosition="start" />
              <Tab value={3}
                label="Installation"
                icon={<ConstructionIcon sx={{ fontSize: "1.1rem" }} />}
                iconPosition="start"
              />
              <Tab value={4} icon={<ElectricBoltIcon />} label="Start-Up" iconPosition="start" />
              <Tab value={5} icon={<FactCheckIcon />} label="Final Check" iconPosition="start" />
              <Tab value={6} icon={<HandshakeIcon />} label="Handover" iconPosition="start" />
              <Tab value={7} icon={<VerifiedIcon />} label="Warranty and Service" iconPosition="start" />
            </Tabs>
          </Box>
        </Paper>

        {/* TAB 0: OVERVIEW (INFO GRID + 10-STAGE PIPELINE STEPPER) */}
        {activeTab === 0 && (
          <Grid container spacing={2.5} sx={{ mb: 2.5 }}>
            {/* Left Column: Customer & System Details */}
            <Grid size={{ xs: 12, lg: 6 }}>
              <Paper
                elevation={0}
                sx={{
                  p: 2.5,
                  borderRadius: "14px",
                  border: `1px solid ${COLORS.border}`,
                  backgroundColor: COLORS.card,
                  height: "100%",
                  boxSizing: "border-box",
                  display: "flex",
                  flexDirection: "column",
                  gap: 2.5,
                }}
              >
                {/* Customer Profile */}
                <Box>
                  <Typography
                    sx={{
                      fontSize: "0.75rem",
                      fontWeight: 800,
                      color: "#111827",
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
                      mb: 1.5,
                    }}
                  >
                    Customer & Site Profile
                  </Typography>

                  <Grid container spacing={2}>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                        Customer Name
                      </Typography>
                      <Typography sx={{ fontSize: "0.9rem", fontWeight: 700, color: "#111827" }}>
                        {project.customer_name}
                      </Typography>
                    </Grid>

                    <Grid size={{ xs: 12, sm: 6 }}>
                      <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                        Mobile Phone
                      </Typography>
                      <Stack sx={{ alignItems: "center", gap: 0.5 }} direction="row"  >
                        <PhoneIcon sx={{ fontSize: 15, color: "#2563EB" }} />
                        <Typography
                          component="a"
                          href={`tel:${project.customer_phone}`}
                          sx={{
                            fontSize: "0.9rem",
                            fontWeight: 700,
                            color: "#2563EB",
                            textDecoration: "none",
                            "&:hover": { textDecoration: "underline" },
                          }}
                        >
                          {project.customer_phone || "—"}
                        </Typography>
                      </Stack>
                    </Grid>

                    <Grid size={12}>
                      <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                        Installation Site Location
                      </Typography>
                      <Stack direction="row"   sx={{alignItems: "flex-start", gap: 0.6,  mt: 0.2 }}>
                        <LocationOnIcon sx={{ fontSize: 17, color: COLORS.textMuted, mt: 0.2 }} />
                        <Typography sx={{ fontSize: "0.85rem", color: "#111827" }}>
                          {[project.customer_address, project.city, project.state, project.pincode]
                            .filter(Boolean)
                            .join(", ") || "Site address not specified"}
                        </Typography>
                      </Stack>
                    </Grid>
                  </Grid>
                </Box>

                <Divider />

                {/* Solar Engineering Specs */}
                <Box>
                  <Typography
                    sx={{
                      fontSize: "0.75rem",
                      fontWeight: 800,
                      color: "#111827",
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
                      mb: 1.5,
                    }}
                  >
                    Solar Technical Specifications
                  </Typography>

                  <Grid container spacing={2}>
                    <Grid size={{ xs: 12, sm: 4 }}>
                      <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                        System Capacity
                      </Typography>
                      <Stack direction="row"   sx={{alignItems: "center", gap: 0.6,  mt: 0.2 }}>
                        <SolarPowerIcon sx={{ fontSize: 20, color: "#D97706" }} />
                        <Typography sx={{ fontSize: "0.95rem", fontWeight: 800, color: "#111827" }}>
                          {parseFloat(project.system_capacity_kw || 1).toFixed(2)} kW
                        </Typography>
                      </Stack>
                    </Grid>

                    <Grid size={{ xs: 12, sm: 4 }}>
                      <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                        Solar Modules
                      </Typography>
                      <Typography sx={{ fontSize: "0.9rem", fontWeight: 700, color: "#111827", mt: 0.2 }}>
                        {project.panel_count ? `${project.panel_count} Panels` : "Standard Array"}
                      </Typography>
                    </Grid>

                    <Grid size={{ xs: 12, sm: 4 }}>
                      <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                        Grid Inverter
                      </Typography>
                      <Typography sx={{ fontSize: "0.9rem", fontWeight: 700, color: "#111827", mt: 0.2 }}>
                        {project.inverter_kw ? `${project.inverter_kw} kW Smart` : "Grid-Tied"}
                      </Typography>
                    </Grid>
                  </Grid>
                </Box>

                <Divider />

                {/* Project Execution Timeline */}
                <Box>
                  <Typography
                    sx={{
                      fontSize: "0.75rem",
                      fontWeight: 800,
                      color: "#111827",
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
                      mb: 1.5,
                    }}
                  >
                    Project Execution Schedule
                  </Typography>

                  <Grid container spacing={2}>
                    <Grid size={{ xs: 12, sm: 4 }}>
                      <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                        Installation Start Date
                      </Typography>
                      <Typography sx={{ fontSize: "0.85rem", fontWeight: 600, color: "#111827", mt: 0.2 }}>
                        {formatDate(project.installation_start_date)}
                      </Typography>
                    </Grid>

                    <Grid size={{ xs: 12, sm: 4 }}>
                      <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                        Target Completion Date
                      </Typography>
                      <Typography sx={{ fontSize: "0.85rem", fontWeight: 600, color: "#111827", mt: 0.2 }}>
                        {formatDate(project.installation_end_date)}
                      </Typography>
                    </Grid>

                    <Grid size={{ xs: 12, sm: 4 }}>
                      <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                        Actual Handover Date
                      </Typography>
                      <Typography sx={{ fontSize: "0.85rem", fontWeight: 700, color: "#16A34A", mt: 0.2 }}>
                        {formatDate(project.completion_date)}
                      </Typography>
                    </Grid>
                  </Grid>
                </Box>

                {project.notes && (
                  <>
                    <Divider />
                    <Box>
                      <Typography
                        sx={{
                          fontSize: "0.75rem",
                          fontWeight: 800,
                          color: "#111827",
                          textTransform: "uppercase",
                          letterSpacing: "0.04em",
                          mb: 0.6,
                        }}
                      >
                        Project Notes
                      </Typography>
                      <Typography
                        sx={{
                          fontSize: "0.82rem",
                          color: "#111827",
                          backgroundColor: "#F8FAFC",
                          p: 1.5,
                          borderRadius: "8px",
                          border: `1px solid ${COLORS.border}`,
                        }}
                      >
                        {project.notes}
                      </Typography>
                    </Box>
                  </>
                )}
              </Paper>
            </Grid>

            {/* Right Column: 10-STAGE INTERACTIVE PIPELINE STEPPER */}
            <Grid size={{ xs: 12, lg: 6 }}>
              <Paper
                elevation={0}
                sx={{
                  p: 2.5,
                  borderRadius: "14px",
                  border: `1px solid ${COLORS.border}`,
                  backgroundColor: COLORS.card,
                  height: "100%",
                  boxSizing: "border-box",
                }}
              >
                <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", mb: 2, flexWrap: "wrap", gap: 1.5 }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography
                      sx={{
                        fontSize: "0.9rem",
                        fontWeight: 900,
                        color: "#111827",
                        letterSpacing: "-0.01em",
                      }}
                    >
                      Delivery milestones
                    </Typography>
                    <Typography sx={{ fontSize: "0.74rem", color: "#111827", mt: 0.3 }}>
                      Track your delivery milestones, approvals and customer handover
                    </Typography>
                  </Box>
                  <Chip
                    size="small"
                    label={`${progressPct}% of workflow`}
                    sx={{
                      height: 24,
                      fontSize: "0.74rem",
                      fontWeight: 800,
                      backgroundColor: "#EFF6FF",
                      color: "#1D4ED8",
                      border: "1px solid #BFDBFE",
                    }}
                  />
                </Box>

                {/* Stepper Progress Bar */}
                <Box sx={{ mb: 2.5 }}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.5 }}>
                    <Typography sx={{ fontSize: "0.72rem", fontWeight: 700, color: "#111827" }}>
                      Stage {currentStageIndex + 1} of {STAGES.length}: {stageConfig.label}
                    </Typography>
                    <Typography sx={{ fontSize: "0.72rem", fontWeight: 800, color: stageConfig.color }}>
                      {progressPct}% of workflow
                    </Typography>
                  </Box>
                  <LinearProgress
                    variant="determinate"
                    value={progressPct}
                    sx={{
                      height: 7,
                      borderRadius: 4,
                      backgroundColor: "#F1F5F9",
                      "& .MuiLinearProgress-bar": {
                        borderRadius: 4,
                        backgroundColor: stageConfig.dot,
                      },
                    }}
                  />
                </Box>

                {/* 10 Vertical Milestones */}
                <Stack spacing={1.5}>
                  {STAGES.map((stageName, index) => {
                    const isSkipped = Number(project.subsidy_applicable) === 0 && ['Subsidy Applied','Subsidy Received'].includes(stageName);
                    const isCompleted = !isSkipped && index < currentStageIndex;
                    const isCurrent = index === currentStageIndex;
                    const itemConfig = getStageConfig(stageName);
                    const nextStageCandidate = index + 1 < STAGES.length ? STAGES[index + 1] : null;

                    const matchingLog = project.stage_logs?.find(
                      (l) => l.to_stage === stageName && l.from_stage !== l.to_stage
                    );

                    return (
                      <Box
                        key={stageName}
                        sx={{
                          p: 1.5,
                          borderRadius: "10px",
                          border: `1px solid ${
                            isCurrent
                              ? itemConfig.border
                              : isCompleted
                              ? "#DCFCE7"
                              : COLORS.border
                          }`,
                          backgroundColor: isCurrent
                            ? itemConfig.bg
                            : isCompleted
                            ? "#F0FDF4"
                            : "#F8FAFC",
                          transition: "all 0.18s ease-in-out",
                        }}
                      >
                        <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.2 }}>
                          {/* Step Icon */}
                          <Box sx={{ mt: 0.2 }}>
                            {isCompleted ? (
                              <CheckCircleIcon sx={{ fontSize: 20, color: "#16A34A" }} />
                            ) : isCurrent ? (
                              <RadioButtonCheckedIcon
                                sx={{
                                  fontSize: 20,
                                  color: itemConfig.dot,
                                  animation: "pulse 1.8s infinite",
                                  "@keyframes pulse": {
                                    "0%": { transform: "scale(0.95)" },
                                    "50%": { transform: "scale(1.15)" },
                                    "100%": { transform: "scale(0.95)" },
                                  },
                                }}
                              />
                            ) : (
                              <RadioButtonUncheckedIcon sx={{ fontSize: 20, color: "#94A3B8" }} />
                            )}
                          </Box>

                          {/* Content */}
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 0.5 }}>
                              <Typography
                                sx={{
                                  fontSize: "0.82rem",
                                  fontWeight: isCurrent ? 800 : isCompleted ? 700 : 600,
                                  color: isCurrent
                                    ? itemConfig.color
                                    : isCompleted
                                    ? "#16A34A"
                                    : COLORS.textPrimary,
                                }}
                              >
                                {index + 1}. {getStageConfig(stageName).label}
                                {isSkipped && <Chip size="small" label="Not applicable · Skipped" sx={{ ml: 1 }} />}
                                {['Subsidy Applied','Subsidy Received'].includes(stageName) && <Chip size="small" sx={{ ml: 1 }} label="Auto-sync + manual stage change" />}
                              </Typography>

                              {isCurrent && (
                                <Box
                                  sx={{
                                    px: 1,
                                    py: 0.2,
                                    borderRadius: "4px",
                                    backgroundColor: itemConfig.dot,
                                    color: "#FFFFFF",
                                    fontSize: "0.68rem",
                                    fontWeight: 800,
                                    letterSpacing: "0.02em",
                                  }}
                                >
                                  CURRENT ACTIVE STAGE
                                </Box>
                              )}
                            </Box>

                            {stageName === 'Subsidy Received' && !isCompleted && !isCurrent && !isSkipped && <Typography variant="body2" sx={{ mt: 0.75 }}>Waiting: {project.subsidy_tracker ? `tracker at ${project.subsidy_tracker.portal_status.replaceAll('_', ' ')}, day ${project.subsidy_tracker.days_in_stage || 0}` : 'Tracker not created'}</Typography>}

                            <Typography sx={{ fontSize: "0.72rem", color: "#111827", mt: 0.3 }}>
                              {itemConfig.description}
                            </Typography>

                            {/* Completed Timestamp or 1-Click Advance Button */}
                            {isCompleted && matchingLog?.created_at && (
                              <Typography sx={{ fontSize: "0.68rem", color: "#15803D", mt: 0.4 }}>
                                Completed on {formatDateTime(matchingLog.created_at)}
                              </Typography>
                            )}

                            {isCurrent && nextStageCandidate && canEdit && !['Warranty Period'].includes(nextStageCandidate) && (
                              <Box sx={{ mt: 1.2 }}>
                                <Button
                                  size="small"
                                  variant="contained"
                                  endIcon={<ArrowForwardIcon sx={{ fontSize: 15 }} />}
                                  onClick={() => handleQuickAdvance(nextStageCandidate)}
                                  disabled={updatingStage}
                                  sx={{
                                    height: 28,
                                    borderRadius: "6px",
                                    textTransform: "none",
                                    fontWeight: 700,
                                    fontSize: "0.74rem",
                                    px: 1.8,
                                    backgroundColor: itemConfig.color,
                                    color: "#FFFFFF",
                                    "&:hover": { opacity: 0.9 },
                                  }}
                                >
                                  Advance to: {nextStageCandidate}
                                </Button>
                              </Box>
                            )}
                          </Box>
                        </Box>
                      </Box>
                    );
                  })}
                </Stack>
              </Paper>
            </Grid>
          </Grid>
        )}

        {/* TAB 1: STAGE HISTORY */}
        {activeTab === 1 && (
          <Paper
            elevation={0}
            sx={{
              p: 2.5,
              borderRadius: "14px",
              border: `1px solid ${COLORS.border}`,
              backgroundColor: COLORS.card,
              mb: 2.5,
            }}
          >
            <Typography variant="h6" sx={{ fontWeight: 800, fontSize: "1.05rem", mb: 2 }}>
              Stage Transition Audit Trail
            </Typography>
            {!project.stage_logs?.length ? (
              <Typography sx={{ fontSize: "0.82rem", color: "#111827" }}>
                No stage changes logged yet.
              </Typography>
            ) : (
              <Stack spacing={1.5}>
                {project.stage_logs?.map((log) => (
                  <Box
                    key={log.id}
                    sx={{
                      p: 1.5,
                      borderRadius: "10px",
                      backgroundColor: "#F8FAFC",
                      border: `1px solid ${COLORS.border}`,
                    }}
                  >
                    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 0.5, flexWrap: "wrap", gap: 1 }}>
                      <Stack sx={{ alignItems: "center", gap: 1 }} direction="row"  >
                        <Typography sx={{ fontSize: "0.82rem", fontWeight: 700 }}>
                          {log.from_stage ? `${log.from_stage} → ` : ""}
                          <Box component="span" sx={{ color: "#2563EB" }}>
                            {getStageConfig(log.to_stage).label}
                          </Box>
                        </Typography>
                      </Stack>
                      <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                        {formatDateTime(log.created_at)}
                      </Typography>
                    </Box>
                    <Typography sx={{ fontSize: "0.74rem", color: "#111827" }}>
                      Changed by: <strong>{log.changed_by_name || "System"}</strong>
                    </Typography>
                    {log.notes && (
                      <Typography sx={{ fontSize: "0.74rem", color: "#111827", mt: 0.5, fontStyle: "italic" }}>
                        "{log.notes}"
                      </Typography>
                    )}
                  </Box>
                ))}
              </Stack>
            )}
          </Paper>
        )}

        {/* TAB 2: PRE-INSTALL INSPECTION */}
        {activeTab === 2 && (
          <Box sx={{ mt: 1 }}>
            <Box component="fieldset" disabled={!canEdit} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
              <PreInstallInspection project={project} projectId={project?.id || id} />
            </Box>
          </Box>
        )}

        {activeTab === 8 && <Procurement project={project} readOnly={!canEdit} onSaved={fetchProjectDetails}/>}
        {/* TAB 3: INSTALLATION PROGRESS */}
        {activeTab === 3 && (
          <Box sx={{ mt: 1 }}>
            <Box component="fieldset" disabled={!canEdit} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
              <InstallationProgress readOnly={!canEdit} project={project} projectId={project?.id || id} />
            </Box>
          </Box>
        )}

        {/* TAB 4: COMMISSIONING */}
        {activeTab === 4 && (
          <Box sx={{ mt: 1 }}>
            <Box component="fieldset" disabled={!canEdit} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
              <Commissioning project={project} projectId={project?.id || id} />
            </Box>
          </Box>
        )}

        {/* TAB 5: FINAL INSPECTION */}
        {activeTab === 5 && (
          <Box sx={{ mt: 1 }}>
            <Box component="fieldset" disabled={!canEdit} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
              <FinalInspection project={project} projectId={project?.id || id} />
            </Box>
          </Box>
        )}

        {/* TAB 6: CUSTOMER HANDOVER */}
        {activeTab === 6 && (
          <Box sx={{ mt: 1 }}>
            <Box component="fieldset" disabled={!canEdit} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
              <CustomerHandover allowInvoiceLookup={!isApplicationManager} readOnly={!canEdit} project={project} projectId={project?.id || id} />
            </Box>
          </Box>
        )}

        {/* TAB 7: WARRANTY & AMC */}
        {activeTab === 7 && (
          <Box sx={{ mt: 1 }}>
            <Box component="fieldset" disabled={!canEdit} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
              <WarrantyAMC readOnly={!canEdit} project={project} projectId={project?.id || id} />
            </Box>
          </Box>
        )}


      </Box>

      {/* ============================================================== */}
      {/* CHANGE STAGE DIALOG                                            */}
      {/* ============================================================== */}
      <Dialog
        open={stageDialogOpen}
        onClose={() => !updatingStage && setStageDialogOpen(false)}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: { borderRadius: "16px", p: 1 },
        }}
      >
        <DialogTitle
          sx={{
            fontWeight: 800,
            fontSize: "1.1rem",
            color: COLORS.textPrimary,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          Change Project Stage
          <IconButton
            size="small"
            onClick={() => setStageDialogOpen(false)}
            disabled={updatingStage}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <Box component="form" onSubmit={handleSubmitStageChange}>
          <DialogContent dividers sx={{ borderColor: COLORS.border, py: 2.5 }}>
            <Box sx={{ mb: 2.5 }}>
              <Typography sx={{ fontSize: "0.72rem", color: "#111827", mb: 0.5 }}>
                Current Active Stage
              </Typography>
              {renderStageBadge(project.stage)}
            </Box>

            <Box sx={{ mb: 2.5 }}>
              <Typography
                sx={{
                  fontSize: "0.75rem",
                  fontWeight: 800,
                  color: "#111827",
                  mb: 0.8,
                }}
              >
                Select New Execution Stage *
              </Typography>
              <FormControl fullWidth size="small">
                <Select
                  inputProps={{ 'aria-label': 'New execution stage' }}
                  value={nextStage}
                  onChange={(e) => setNextStage(e.target.value)}
                  sx={{ borderRadius: "8px" }}
                >
                  {STAGES.filter(stg => stg !== 'Warranty Period' && !(Number(project.subsidy_applicable) === 0 && ['Subsidy Applied', 'Subsidy Received'].includes(stg))).map((stg) => (
                    <MenuItem key={stg} value={stg} disabled={stg === "Warranty Period"} sx={{ fontSize: "0.82rem" }}>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <Box
                          sx={{
                            width: 6,
                            height: 6,
                            borderRadius: "50%",
                            backgroundColor: STAGE_CONFIG[stg]?.dot || "#94A3B8",
                          }}
                        />
                        <span>
                          {STAGES.indexOf(stg) + 1}. {stg}
                        </span>
                      </Box>
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>

            {['Subsidy Applied', 'Subsidy Received'].includes(nextStage) && <Alert severity="info">
              This changes the project milestone only. Subsidy Tracker auto-sync remains active. Credit amount, date and UTR are managed separately in the tracker.
            </Alert>}
            <Box>
              <Typography
                sx={{
                  fontSize: "0.75rem",
                  fontWeight: 800,
                  color: "#111827",
                  mb: 0.8,
                }}
              >
                Notes (optional)
              </Typography>
              <TextField
                fullWidth
                multiline
                rows={4}
                placeholder="Reason for change, approvals received, or milestone status..."
                value={stageNotes}
                onChange={(e) => setStageNotes(e.target.value)}
                sx={{
                  "& .MuiOutlinedInput-root": {
                    borderRadius: "8px",
                    minHeight: "100px",
                    alignItems: "flex-start",
                  },
                }}
              />
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button
              onClick={() => setStageDialogOpen(false)}
              disabled={updatingStage}
              sx={{ textTransform: "none", fontWeight: 600, color: COLORS.textSecondary }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={updatingStage}
              sx={{
                textTransform: "none",
                fontWeight: 700,
                backgroundColor: COLORS.secondary,
                px: 3,
                "&:hover": { backgroundColor: "#D97706" },
              }}
            >
              {updatingStage ? "Updating..." : "Update Stage"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* ============================================================== */}
      {/* EDIT PROJECT DIALOG (FIXED IMAGE 2 SQUISHING - SPACIOUS maxWidth="md") */}
      {/* ============================================================== */}
      <Dialog
        open={editDialogOpen}
        onClose={() => !updatingProject && setEditDialogOpen(false)}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: { borderRadius: "16px", p: 1 },
        }}
      >
        <DialogTitle
          sx={{
            fontWeight: 900,
            fontSize: "1.15rem",
            color: COLORS.textPrimary,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          Edit Solar Project Details
          <IconButton
            size="small"
            onClick={() => setEditDialogOpen(false)}
            disabled={updatingProject}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <Box component="form" onSubmit={handleSubmitEdit}>
          <DialogContent dividers sx={{ borderColor: COLORS.border, py: 2.5 }}>
            <Stack spacing={3}>
              {/* Group 1: Customer Profile */}
              <Box>
                <Typography
                  sx={{
                    fontSize: "0.75rem",
                    fontWeight: 800,
                    color: "#111827",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    mb: 1.5,
                  }}
                >
                  Customer & Contact Information
                </Typography>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      fullWidth
                      size="small"
                      required
                      label="Customer Full Name *"
                      value={editFormData.customer_name}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, customer_name: e.target.value })
                      }
                    />
                  </Grid>

                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      fullWidth
                      size="small"
                      required
                      label="Customer Mobile Phone *"
                      value={editFormData.customer_phone}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, customer_phone: e.target.value })
                      }
                    />
                  </Grid>

                  <Grid size={12}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Site Installation Address"
                      value={editFormData.customer_address}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, customer_address: e.target.value })
                      }
                    />
                  </Grid>

                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      label="City"
                      value={editFormData.city}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, city: e.target.value })
                      }
                    />
                  </Grid>

                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      label="State"
                      value={editFormData.state}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, state: e.target.value })
                      }
                    />
                  </Grid>

                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Pincode"
                      value={editFormData.pincode}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, pincode: e.target.value })
                      }
                    />
                  </Grid>
                </Grid>
              </Box>

              <Divider />

              {/* Group 2: Solar Technical Specs */}
              <Box>
                <Typography
                  sx={{
                    fontSize: "0.75rem",
                    fontWeight: 800,
                    color: "#111827",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    mb: 1.5,
                  }}
                >
                  Technical Solar System Specifications
                </Typography>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      step="0.1"
                      required
                      label="System Capacity (kW) *"
                      value={editFormData.system_capacity_kw}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, system_capacity_kw: e.target.value })
                      }
                    />
                  </Grid>

                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      label="Panel Count (pcs)"
                      value={editFormData.panel_count}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, panel_count: e.target.value })
                      }
                    />
                  </Grid>

                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      step="0.1"
                      label="Inverter Size (kW)"
                      value={editFormData.inverter_kw}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, inverter_kw: e.target.value })
                      }
                    />
                  </Grid>
                </Grid>
              </Box>

              <Divider />

              {/* Group 3: Schedule Dates */}
              <Box>
                <Typography
                  sx={{
                    fontSize: "0.75rem",
                    fontWeight: 800,
                    color: "#111827",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    mb: 1.5,
                  }}
                >
                  Project Execution Schedule Dates
                </Typography>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      type="date"
                      InputLabelProps={{ shrink: true }}
                      label="Install Start Date"
                      value={editFormData.installation_start_date}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          installation_start_date: e.target.value,
                        })
                      }
                    />
                  </Grid>

                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      type="date"
                      InputLabelProps={{ shrink: true }}
                      label="Install End Date"
                      value={editFormData.installation_end_date}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          installation_end_date: e.target.value,
                        })
                      }
                    />
                  </Grid>

                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      type="date"
                      InputLabelProps={{ shrink: true }}
                      label="Actual Handover Date"
                      value={editFormData.completion_date}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          completion_date: e.target.value,
                        })
                      }
                    />
                  </Grid>
                </Grid>
              </Box>

              <Divider />

              {/* Group 4: Notes (FULL WIDTH - NEVER SQUISHED) */}
              <Box>
                <Typography
                  sx={{
                    fontSize: "0.75rem",
                    fontWeight: 800,
                    color: "#111827",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    mb: 1.5,
                  }}
                >
                  Project Notes & Special Instructions
                </Typography>
                <TextField
                  fullWidth
                  multiline
                  rows={4}
                  placeholder="Installation notes, customer requests, or site hurdles..."
                  value={editFormData.notes}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, notes: e.target.value })
                  }
                  sx={{
                    "& .MuiOutlinedInput-root": {
                      borderRadius: "8px",
                      minHeight: "100px",
                      alignItems: "flex-start",
                    },
                  }}
                />
              </Box>

              <Divider />

              {Number(user?.role_id) === 1 && <TextField select label="Subsidy applicability" value={editFormData.subsidy_applicable ?? 1}
                onChange={e => setEditFormData(p => ({ ...p, subsidy_applicable: Number(e.target.value) }))}>
                <MenuItem value={1}>Applicable ? residential subsidy claim</MenuItem>
                <MenuItem value={0}>Not applicable ? commercial / customer opted out</MenuItem>
              </TextField>}

              {/* Group 5: Commercial Contract & Handover Payment Sync */}
              <Box>
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1.5 }}>
                  <Typography
                    sx={{
                      fontSize: "0.75rem",
                      fontWeight: 800,
                      color: "#111827",
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
                    }}
                  >
                    Commercial Contract & Handover Payment Sync
                  </Typography>
                  <Chip
                    size="small"
                    label={
                      (() => {
                        const cost = Number(editFormData.total_cost) || 0;
                        const rec = Number(editFormData.amount_received) || 0;
                        const bal = Math.max(0, cost - rec);
                        if (cost === 0) return "Pending Valuation";
                        if (bal === 0) return "100% Paid (Handover Cleared)";
                        return `₹${bal.toLocaleString("en-IN")} Pending`;
                      })()
                    }
                    sx={{
                      height: 20,
                      fontSize: "0.7rem",
                      fontWeight: 800,
                      bgcolor:
                        Number(editFormData.total_cost) > 0 &&
                        Math.max(0, (Number(editFormData.total_cost) || 0) - (Number(editFormData.amount_received) || 0)) === 0
                          ? "#DCFCE7"
                          : "#FEF3C7",
                      color:
                        Number(editFormData.total_cost) > 0 &&
                        Math.max(0, (Number(editFormData.total_cost) || 0) - (Number(editFormData.amount_received) || 0)) === 0
                          ? "#166534"
                          : "#92400E",
                    }}
                  />
                </Box>
                <Alert severity="info" sx={{ mb: 1.5, py: 0.3, fontSize: "0.75rem" }}>
                  Handover Lock: If Balance Due &gt; 0, Customer Handover stage completion and official handover dossiers cannot be released.
                </Alert>

                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      label="Total Project Cost (₹)"
                      placeholder="e.g. 250000"
                      value={editFormData.total_cost}
                      onChange={(e) => {
                        const val = e.target.value;
                        const rec = Number(editFormData.amount_received) || 0;
                        const cost = Number(val) || 0;
                        const bal = Math.max(0, cost - rec);
                        setEditFormData({
                          ...editFormData,
                          total_cost: val,
                          payment_status: cost > 0 && bal === 0 ? "Completed" : (rec > 0 ? "Partial" : "Pending"),
                        });
                      }}
                      InputProps={{
                        startAdornment: <Typography sx={{ fontSize: "0.85rem", color: "#111827", mr: 0.5 }}>₹</Typography>,
                      }}
                    />
                  </Grid>

                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      label="Amount Received (₹)"
                      placeholder="e.g. 100000"
                      value={editFormData.amount_received}
                      onChange={(e) => {
                        const val = e.target.value;
                        const cost = Number(editFormData.total_cost) || 0;
                        const rec = Number(val) || 0;
                        const bal = Math.max(0, cost - rec);
                        setEditFormData({
                          ...editFormData,
                          amount_received: val,
                          payment_status: cost > 0 && bal === 0 ? "Completed" : (rec > 0 ? "Partial" : "Pending"),
                        });
                      }}
                      InputProps={{
                        startAdornment: <Typography sx={{ fontSize: "0.85rem", color: "#111827", mr: 0.5 }}>₹</Typography>,
                      }}
                    />
                  </Grid>

                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Balance Due (Live)"
                      disabled
                      value={
                        (() => {
                          const cost = Number(editFormData.total_cost) || 0;
                          const rec = Number(editFormData.amount_received) || 0;
                          return `₹${Math.max(0, cost - rec).toLocaleString("en-IN")}`;
                        })()
                      }
                      sx={{
                        "& .MuiInputBase-input": {
                          fontWeight: 700,
                          color:
                            Math.max(0, (Number(editFormData.total_cost) || 0) - (Number(editFormData.amount_received) || 0)) > 0
                              ? "#DC2626"
                              : "#16A34A",
                        },
                      }}
                    />
                  </Grid>
                </Grid>
              </Box>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button
              onClick={() => setEditDialogOpen(false)}
              disabled={updatingProject}
              sx={{ textTransform: "none", fontWeight: 600, color: COLORS.textSecondary }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={updatingProject}
              sx={{
                textTransform: "none",
                fontWeight: 700,
                backgroundColor: COLORS.primary,
                px: 3,
                "&:hover": { backgroundColor: COLORS.primaryHover },
              }}
            >
              {updatingProject ? "Saving..." : "Save Changes"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* DELETE PROJECT CONFIRMATION DIALOG */}
      <Dialog
        open={deleteConfirmOpen}
        role="alertdialog"
        onClose={() => !deleting && setDeleteConfirmOpen(false)}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: { borderRadius: "14px", p: 1 },
        }}
      >
        <DialogTitle sx={{ fontWeight: 800, fontSize: "1.05rem" }}>
          Delete Solar Project?
        </DialogTitle>
        <DialogContent dividers sx={{ borderColor: COLORS.border }}>
          <Typography variant="body2" sx={{ color: "#111827", mb: 1.5 }}>
            Are you sure you want to delete project{" "}
            <strong>{project?.project_number}</strong> for{" "}
            <strong>{project?.customer_name}</strong>?
          </Typography>
          <Typography variant="caption" sx={{ color: "#DC2626", fontWeight: 600 }}>
            This action will soft-delete the project record. Related site inspections and logs will be preserved.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 1.5 }}>
          <Button
            onClick={() => setDeleteConfirmOpen(false)}
            disabled={deleting}
            sx={{ textTransform: "none", fontWeight: 600, color: COLORS.textSecondary }}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleConfirmDelete}
            disabled={deleting}
            sx={{ textTransform: "none", fontWeight: 700 }}
          >
            {deleting ? "Deleting..." : "Delete Project"}
          </Button>
        </DialogActions>
      </Dialog>
    </ProjectWorkspace>
  );
}
