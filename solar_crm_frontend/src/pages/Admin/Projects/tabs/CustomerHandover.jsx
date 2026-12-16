import { uiColors } from '../../../../theme/tokens';
import AmcPlanManager from '../../../../components/AmcPlanManager';
import { useState, useEffect, useCallback, useMemo } from "react";
import axios from "axios";
import api from "../../../../api/axios";
import {
  Box,
  Grid,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Button,
  Typography,
  Divider,
  Chip,
  CircularProgress,
  IconButton,
  Tooltip,
  Alert,
  Stack,
  Checkbox,
  Rating,
  FormHelperText,
  Paper,
  FormControlLabel,
} from "@mui/material";

// Icons from @mui/icons-material
import HandshakeIcon from "@mui/icons-material/Handshake";
import EditIcon from "@mui/icons-material/Edit";
import VerifiedIcon from "@mui/icons-material/Verified";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CloseIcon from "@mui/icons-material/Close";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import PhotoCameraIcon from "@mui/icons-material/PhotoCamera";
import SignatureCapture from "../../../../components/SignatureCapture";
import SchoolIcon from "@mui/icons-material/School";
import SolarPowerIcon from "@mui/icons-material/SolarPower";
import ElectricBoltIcon from "@mui/icons-material/ElectricBolt";
import BuildIcon from "@mui/icons-material/Build";
import SupportAgentIcon from "@mui/icons-material/SupportAgent";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";

const COLORS = {
  primary: uiColors.primary,
  secondary: "#F59E0B",
  success: "#10B981",
  error: "#EF4444",
  warning: "#F97316",
  bg: "#F8FAFC",
  cardBg: "#FFFFFF",
  border: "#E2E8F0",
  textPrimary: "#111827",
  textSecondary: "#374151",
  textMuted: "#94A3B8",
};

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

const addYearsToDate = (baseDateStr, years) => {
  if (!baseDateStr) return "";
  try {
    const d = new Date(baseDateStr);
    if (isNaN(d.getTime())) return "";
    d.setFullYear(d.getFullYear() + parseInt(years || 0, 10));
    return d.toISOString().split("T")[0];
  } catch {
    return "";
  }
};

const addDaysToDate = (baseDateStr, days) => {
  if (!baseDateStr) return "";
  try {
    const d = new Date(baseDateStr);
    if (isNaN(d.getTime())) return "";
    d.setDate(d.getDate() + parseInt(days || 0, 10));
    return d.toISOString().split("T")[0];
  } catch {
    return "";
  }
};

const DEFAULT_DOSSIER_CHECKLIST = [
  { id: "comm_cert", label: "Plant Start-Up Certificate ", checked: false, required: true },
  { id: "discom_metering", label: "Net Meter Report (from DISCOM)", checked: false, required: true },
  { id: "gst_invoice", label: "Final Invoice and Payment Receipt", checked: false, required: true },
  { id: "oem_warranty", label: "Warranty Cards (25 years panels, 5 years inverter)", checked: false, required: true },
  { id: "om_manual", label: "User Manual and Safety Guide", checked: false, required: false },
];

export default function CustomerHandover({ project, projectId, readOnly = false, allowInvoiceLookup = true }) {
  const targetProjectId = project?.id || projectId;

  // Sensible default dates: Handover 2 days after Final Inspection (12 Nov 2026)
  const defaultHandoverDate = new Date().toLocaleDateString("en-CA");
  const finalInspectionDate = ""; // Final inspection date is not part of the project summary response.

  const [handover, setHandover] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [financials, setFinancials] = useState({
    contractValue: 0,
    amountPaid: 0,
    balanceDue: 0,
    paymentStatus: "Pending",
    invoiceNumber: "",
  });

  const [bannerAlert, setBannerAlert] = useState(null);

  // Payment Record / Update Dialog State
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentFormData, setPaymentFormData] = useState({
    contract_value: "",
    amount_paid: "",
    new_collection: "",
    payment_mode: "Bank Transfer (NEFT/RTGS)",
    payment_ref: "",
  });
  const [updatingPayment, setUpdatingPayment] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    handover_date: defaultHandoverDate,
    handover_manager: "",
    warranty_start_date: defaultHandoverDate,
    module_warranty_years: 25,
    module_warranty_end: addYearsToDate(defaultHandoverDate, 25),
    inverter_warranty_years: 5,
    inverter_warranty_end: addYearsToDate(defaultHandoverDate, 5),
    workmanship_warranty_years: 5,
    workmanship_warranty_end: addYearsToDate(defaultHandoverDate, 5),
    amc_warranty_years: Number(project?.subsidy_applicable)!==0 ? 5 : 1,
    amc_warranty_end: addYearsToDate(defaultHandoverDate, Number(project?.subsidy_applicable)!==0 ? 5 : 1),
    first_service_due_date: addDaysToDate(defaultHandoverDate, 90),
    training_completed: "", // Unselected by default
    app_demo_completed: "", // Unselected by default
    monitoring_app_access_shared: 0,
    emergency_contact_given: 0,
    operation_manual: 0,
    warranty_card: 0,
    maintenance_schedule: 0,
    inverter_manual: 0,
    documents_pack_checklist: DEFAULT_DOSSIER_CHECKLIST,
    customer_signature: 0, // Unselected by default
    signature_signatory_name: project?.customer_name || "",
    signature_phone: project?.customer_phone || "",
    signed_docket_url: "",
    signature_data: "",
    handover_photo_url: "",
    customer_rating: 0,
    customer_feedback: "",
    review_token: "",
    review_status: "pending",
    review_submitted_at: null,
    customer_reviewer_name: "",
    handover_status: "Pending", // Default Pending as requested
    remarks: "",
  });

  const getAuthHeader = () => {
    const token = localStorage.getItem("token");
    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  };

  const getApiUrl = (endpoint) => {
    const base = api.defaults.baseURL || "/api";
    return `${base.replace(/\/$/, "")}${endpoint}`;
  };

  // Fetch Handover details & Invoice billing
  const fetchHandoverAndFinancials = useCallback(async () => {
    if (!targetProjectId) return;
    setLoading(true);
    try {
      // 1. Fetch Handover Record
      const url = getApiUrl(`/projects/${targetProjectId}/handover`);
      const res = await axios.get(url, { headers: getAuthHeader() });
      const record = res.data?.handover;

      if (record) {
        setHandover(record);
        setFormData({
          handover_date: record.handover_date ? record.handover_date.split("T")[0] : defaultHandoverDate,
          handover_manager: record.handover_manager || "",
          warranty_start_date: record.warranty_start_date ? record.warranty_start_date.split("T")[0] : (record.handover_date ? record.handover_date.split("T")[0] : defaultHandoverDate),
          module_warranty_years: record.module_warranty_years || 25,
          module_warranty_end: record.module_warranty_end ? record.module_warranty_end.split("T")[0] : addYearsToDate(record.warranty_start_date || defaultHandoverDate, 25),
          inverter_warranty_years: record.inverter_warranty_years || 5,
          inverter_warranty_end: record.inverter_warranty_end ? record.inverter_warranty_end.split("T")[0] : addYearsToDate(record.warranty_start_date || defaultHandoverDate, 5),
          workmanship_warranty_years: record.workmanship_warranty_years || 5,
          workmanship_warranty_end: record.workmanship_warranty_end ? record.workmanship_warranty_end.split("T")[0] : addYearsToDate(record.warranty_start_date || defaultHandoverDate, 5),
          amc_warranty_years: record.amc_warranty_years ?? (Number(project?.subsidy_applicable)!==0 ? 5 : 1),
          amc_warranty_end: record.amc_warranty_end ? record.amc_warranty_end.split("T")[0] : addYearsToDate(record.warranty_start_date || defaultHandoverDate, record.amc_warranty_years ?? (Number(project?.subsidy_applicable)!==0 ? 5 : 1)),
          first_service_due_date: record.first_service_due_date ? record.first_service_due_date.split("T")[0] : addDaysToDate(record.handover_date || defaultHandoverDate, 90),
          training_completed: record.training_completed || "",
          app_demo_completed: record.app_demo_completed || "",
          monitoring_app_access_shared: record.monitoring_app_access_shared !== undefined ? (record.monitoring_app_access_shared ? 1 : 0) : 1,
          emergency_contact_given: record.emergency_contact_given ? 1 : 0,
          operation_manual: record.operation_manual ? 1 : 0,
          warranty_card: record.warranty_card ? 1 : 0,
          maintenance_schedule: record.maintenance_schedule ? 1 : 0,
          inverter_manual: record.inverter_manual ? 1 : 0,
          documents_pack_checklist: DEFAULT_DOSSIER_CHECKLIST.map(doc=>({...doc,checked:!!(record.documents_pack_checklist||[]).find(item=>item.id===doc.id)?.checked})),
          customer_signature: record.customer_signature ? 1 : 0,
          signature_signatory_name: record.signature_signatory_name || project?.customer_name || "",
          signature_phone: record.signature_phone || project?.customer_phone || "",
          signed_docket_url: record.signed_docket_url || "",
          signature_data: record.signature_data || "",
          handover_photo_url: record.handover_photo_url || "",
          customer_rating: record.customer_rating ?? 0,
          customer_feedback: record.customer_feedback || "",
          review_token: record.review_token || "",
          review_status: record.review_status || (record.customer_feedback ? "submitted" : "pending"),
          review_submitted_at: record.review_submitted_at || null,
          customer_reviewer_name: record.customer_reviewer_name || "",
          handover_status: record.handover_status || "Pending",
          remarks: record.remarks || "",
        });
      }

      // 2. Synchronize Commercial Contract & Payment Details (Prioritize project & handover fields)
      let gross = 0;
      let paid = 0;
      let balance = 0;
      let payStatus = "Pending";
      let invNum = "PROJECT-CONTRACT";

      if (record && record.contract_value != null && Number(record.contract_value) > 0) {
        gross = Number(record.contract_value);
        paid = Number(record.amount_paid) || 0;
        balance = Math.max(0, gross - paid);
        payStatus = record.payment_status || (balance <= 0 ? "Paid" : (paid > 0 ? "Partially Paid" : "Pending"));
      } else if (project && project.total_cost != null && Number(project.total_cost) > 0) {
        gross = Number(project.total_cost);
        paid = Number(project.amount_received) || 0;
        balance = Math.max(0, gross - paid);
        payStatus = project.payment_status || (balance <= 0 ? "Paid" : (paid > 0 ? "Partially Paid" : "Pending"));
      }

      // If no direct project contract cost is set, fallback to matching invoices
      if (gross === 0 && !readOnly && allowInvoiceLookup) {
        try {
          const invRes = await axios.get(getApiUrl(`/invoices`), { headers: getAuthHeader() });
          const invList = invRes.data?.data || invRes.data?.invoices || [];
          const phone = (project?.customer_phone || "").replace(/\D/g, "");
          const name = (project?.customer_name || "").toLowerCase();

          const match = invList.find((i) => {
            const invPhone = (i.customer_phone || "").replace(/\D/g, "");
            const invName = (i.customer_name || "").toLowerCase();
            return (phone && invPhone && invPhone === phone) || (name && invName && invName.includes(name));
          });

          if (match) {
            gross = parseFloat(match.net_payable_amount || match.gross_total || 0);
            paid = parseFloat(match.amount_paid || 0);
            balance = parseFloat(match.balance_due || (gross - paid));
            payStatus = match.payment_status || (balance <= 0 ? "Paid" : "Partially Paid");
            invNum = match.invoice_number;
          }
        } catch (e) {
          // ignore
        }
      }

      setFinancials({
        contractValue: gross,
        amountPaid: paid,
        balanceDue: balance,
        paymentStatus: payStatus,
        invoiceNumber: invNum,
      });
    } catch (err) {
      console.error("fetchHandover error:", err);
    } finally {
      setLoading(false);
    }
  }, [targetProjectId, project, defaultHandoverDate, readOnly, allowInvoiceLookup]);

  useEffect(() => {
    fetchHandoverAndFinancials();
  }, [fetchHandoverAndFinancials]);

  // Open Add Payment Dialog
  const handleOpenPaymentDialog = () => {
    setPaymentFormData({
      contract_value: financials.contractValue ? String(financials.contractValue) : "",
      amount_paid: financials.amountPaid ? String(financials.amountPaid) : "",
      new_collection: "",
      payment_mode: "Bank Transfer (NEFT/RTGS)",
      payment_ref: "",
    });
    setPaymentDialogOpen(true);
  };

  // Submit Payment Record
  const handleSavePayment = async (e) => {
    if (e) e.preventDefault();
    setUpdatingPayment(true);
    try {
      const contractVal = Number(paymentFormData.contract_value) || 0;
      const prevPaid = Number(paymentFormData.amount_paid) || 0;
      const additional = Number(paymentFormData.new_collection) || 0;
      const totalPaid = prevPaid + additional;
      const balance = Math.max(0, contractVal - totalPaid);
      const status = contractVal > 0 && balance === 0 ? "Completed" : (totalPaid > 0 ? "Partial" : "Pending");

      // 1. Update project commercial fields
      await axios.put(
        getApiUrl(`/projects/${targetProjectId}`),
        {
          total_cost: contractVal,
          amount_received: totalPaid,
          payment_status: status,
        },
        { headers: getAuthHeader() }
      );

      // 2. Update handover commercial fields
      await axios.put(
        getApiUrl(`/projects/${targetProjectId}/handover`),
        {
          ...formData,
          contract_value: contractVal,
          amount_paid: totalPaid,
          balance_due: balance,
          payment_status: status,
        },
        { headers: getAuthHeader() }
      );

      setFinancials({
        contractValue: contractVal,
        amountPaid: totalPaid,
        balanceDue: balance,
        paymentStatus: status === "Completed" ? "Paid" : status,
        invoiceNumber: financials.invoiceNumber || "DIRECT-CONTRACT",
      });

      setPaymentDialogOpen(false);
      setBannerAlert({
        severity: "success",
        message: balance === 0
          ? "Payment updated: 100% Cleared! Customer Handover is now commercially unlocked."
          : `Payment updated: ₹${additional.toLocaleString("en-IN")} recorded. Remaining balance: ₹${balance.toLocaleString("en-IN")}.`,
      });
    } catch (err) {
      console.error("handleSavePayment error:", err);
      setBannerAlert({
        severity: "error",
        message: err.response?.data?.message || "Failed to update payment details.",
      });
    } finally {
      setUpdatingPayment(false);
    }
  };

  // Recalculate auto warranty end dates when warranty_start_date changes
  const handleWarrantyStartDateChange = (newDate) => {
    setFormData((prev) => ({
      ...prev,
      warranty_start_date: newDate,
      module_warranty_end: addYearsToDate(newDate, prev.module_warranty_years),
      inverter_warranty_end: addYearsToDate(newDate, prev.inverter_warranty_years),
      workmanship_warranty_end: addYearsToDate(newDate, prev.workmanship_warranty_years),
      amc_warranty_end: addYearsToDate(newDate, prev.amc_warranty_years),
    }));
  };

  // Recalculate first service due date when handover_date changes
  const handleHandoverDateChange = (newDate) => {
    setFormData((prev) => ({
      ...prev,
      handover_date: newDate,
      warranty_start_date: newDate,
      first_service_due_date: addDaysToDate(newDate, 90),
      module_warranty_end: addYearsToDate(newDate, prev.module_warranty_years),
      inverter_warranty_end: addYearsToDate(newDate, prev.inverter_warranty_years),
      workmanship_warranty_end: addYearsToDate(newDate, prev.workmanship_warranty_years),
      amc_warranty_end: addYearsToDate(newDate, prev.amc_warranty_years),
    }));
  };

  // Toggle checklist item
  const handleToggleChecklist = (id) => {
    setFormData((prev) => {
      const updated = prev.documents_pack_checklist.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item
      );
      return { ...prev, documents_pack_checklist: updated };
    });
  };

  // Safety Gate: Block "Completed" status if training, app demo, or customer signature is incomplete
  const canCompleteHandover = useMemo(() => {
    const isPaymentCleared = financials.balanceDue <= 0 && (financials.contractValue > 0 || financials.amountPaid > 0);
    return (
      formData.training_completed === "Completed" &&
      formData.app_demo_completed === "Completed" &&
      isPaymentCleared
    );
  }, [formData.training_completed, formData.app_demo_completed, financials.balanceDue, financials.contractValue, financials.amountPaid]);

  const [copiedLink, setCopiedLink] = useState(false);

  // Review URL generated for this project
  const reviewUrl = useMemo(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://solops.cloud";
    return `${origin}/review/${formData.review_token || targetProjectId}`;
  }, [formData.review_token, targetProjectId]);

  const handleCopyReviewLink = () => {
    if (!reviewUrl) return;
    navigator.clipboard.writeText(reviewUrl);
    setCopiedLink(true);
    setBannerAlert({
      severity: "success",
      message: "Customer Review Link copied to clipboard! Share this link with the customer to submit their rating & feedback.",
    });
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleShareWhatsApp = () => {
    const custName = project?.customer_name || formData.signature_signatory_name || "Customer";
    const phone = (project?.customer_phone || formData.signature_phone || "").replace(/\D/g, "");
    const plantKw = project?.system_capacity_kw || "Rooftop Solar";
    const message = `Namaste ${custName} ji,\n\nThank you for choosing us for your ${plantKw} kW Solar Rooftop Installation! Your plant handover is completed.\n\nPlease share your valuable review & rate your installation experience directly using this link:\n${reviewUrl}\n\nThank you,\nSolar Installation & Service Team`;
    const waUrl = phone
      ? `https://api.whatsapp.com/send?phone=${phone.length === 10 ? "91" + phone : phone}&text=${encodeURIComponent(message)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
    window.open(waUrl, "_blank");
  };

  // Handle Save
  const handleSave = async () => {
    // 1. Date Checks
    if (formData.handover_date && formData.handover_date < finalInspectionDate) {
      setBannerAlert({
        severity: "error",
        message: `Date Sequence Error: Handover Date (${formatDate(formData.handover_date)}) cannot be earlier than Final Check Date (${formatDate(finalInspectionDate)}).`,
      });
      return;
    }

    if (formData.warranty_start_date && formData.warranty_start_date < formData.handover_date) {
      setBannerAlert({
        severity: "error",
        message: `Date Sequence Error: Warranty Start Date (${formatDate(formData.warranty_start_date)}) cannot precede the Handover Date (${formatDate(formData.handover_date)}).`,
      });
      return;
    }

    // 2. Safety Gate & Commercial Hold Check: Cannot mark as Completed if balance pending or requirements incomplete
    if (formData.handover_status === "Completed") {
      if (financials.balanceDue > 0) {
        setBannerAlert({
          severity: "error",
          message: `Commercial Hold Block: Handover cannot be completed and documents cannot be released until 100% Payment is received! Pending Balance: ₹${financials.balanceDue.toLocaleString("en-IN")}.`,
        });
        return;
      }
      if (!canCompleteHandover) {
        setBannerAlert({
          severity: "error",
          message: `Still pending: ${[formData.training_completed !== 'Completed' && 'plant training',formData.app_demo_completed !== 'Completed' && 'app demo',financials.balanceDue>0 && `full payment (Rs. ${financials.balanceDue.toLocaleString('en-IN')})`].filter(Boolean).join(', ')}.`,
        });
        return;
      }
    }

    setSaving(true);
    setBannerAlert(null);

    try {
      const url = getApiUrl(`/projects/${targetProjectId}/handover`);
      const payload = {
        ...formData,
        customer_signature: formData.customer_signature ? 1 : 0,
        monitoring_app_access_shared: formData.monitoring_app_access_shared ? 1 : 0,
      };

      if (handover && handover.id) {
        await axios.put(url, payload, { headers: getAuthHeader() });
        window.dispatchEvent(new Event('project-details-changed'));
      } else {
        await axios.post(url, payload, { headers: getAuthHeader() });
        window.dispatchEvent(new Event('project-details-changed'));
      }

      setBannerAlert({
        severity: "success",
        message: "Customer Handover dossier updated successfully!",
      });
      setDialogOpen(false);
      fetchHandoverAndFinancials();
    } catch (err) {
      console.error("Save handover error:", err);
      setBannerAlert({
        severity: "error",
        message: err.response?.data?.message || "Failed to update handover details.",
      });
    } finally {
      setSaving(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case "Completed":
        return { bg: "#DEF7EC", text: "#03543F", border: "#31C48D" };
      case "In Progress":
        return { bg: "#E1EFFE", text: "#1E429F", border: "#76A9FA" };
      case "On Hold":
        return { bg: "#FDF2F2", text: "#9B1C1C", border: "#F98080" };
      default:
        return { bg: "#FEF08A", text: "#713F12", border: "#EAB308" }; // Pending
    }
  };

  const activeStatus = handover?.handover_status || formData.handover_status || "Pending";
  const statusColors = getStatusColor(activeStatus);

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", py: 8 }}>
        <CircularProgress size={36} sx={{ color: COLORS.secondary }} />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 0, width: "100%", minWidth: 0 }}>
      {bannerAlert && (
        <Alert
          severity={bannerAlert.severity}
          onClose={() => setBannerAlert(null)}
          sx={{ mb: 2.5, borderRadius: "10px", fontWeight: 600 }}
        >
          {bannerAlert.message}
        </Alert>
      )}

      {/* HEADER CARD: STAGE BANNER & WORKFLOW STEPPER */}
      <Paper
        elevation={0}
        sx={{
          p: 2.5,
          mb: 3,
          borderRadius: "14px",
          border: `1px solid ${COLORS.border}`,
          backgroundColor: COLORS.cardBg,
        }}
      >
        <Stack
          direction={{ xs: "column", sm: "row" }}


          spacing={2}
          sx={{justifyContent: "space-between", alignItems: { xs: "flex-start", sm: "center" },  mb: 2 }}
        >
          <Box>
            <Stack direction="row"  spacing={1.5} sx={{alignItems: "center",  mb: 0.5 }}>
              <Box
                sx={{
                  backgroundColor: "#FEF3C7",
                  p: 0.8,
                  borderRadius: "8px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <HandshakeIcon sx={{ color: "#D97706", fontSize: 24 }} />
              </Box>
              <Typography variant="h6" sx={{ fontWeight: 800, color: "#111827" }}>
                Customer handover
              </Typography>
              <Chip
                label={activeStatus}
                size="small"
                sx={{
                  fontWeight: 800,
                  fontSize: "0.75rem",
                  backgroundColor: statusColors.bg,
                  color: statusColors.text,
                  border: `1px solid ${statusColors.border}`,
                }}
              />
            </Stack>
            <Typography variant="body2" sx={{ color: "#111827", fontSize: "0.85rem" }}>
              Training, app, warranty and papers given to the customer.
            </Typography>
          </Box>

          <Button
            variant="contained"
            startIcon={<EditIcon />}
            onClick={() => setDialogOpen(true)}
            sx={{
              backgroundColor: COLORS.primary,
              textTransform: "none",
              fontWeight: 700,
              fontSize: "0.82rem",
              borderRadius: "8px",
              px: 2.5,
              py: 0.9,
              "&:hover": { backgroundColor: "#020617" },
            }}
          >
            Update Handover
          </Button>
        </Stack>

        <Alert severity="info" sx={{ mt: 2 }}>
          Current project milestone: {project?.stage || "Not recorded"}. Check Stage History for saved changes and dates.
        </Alert>
      </Paper>

      <Paper elevation={0} sx={{ p: { xs: 2, sm: 3 }, mb: 3, border: `1px solid ${COLORS.border}`, borderRadius: 3 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography fontWeight={700}>Service Plans (AMC)</Typography>
            <Typography variant="body2" color="text.secondary">Set your own paid service plans, price and what is included. Choose a plan in Warranty and Service. No plan is added automatically.</Typography>
          </Box>
          <AmcPlanManager />
        </Stack>
      </Paper>

      {/* COMMERCIAL SAFETY GATE: PAYMENT CLEARANCE STATUS */}
      <Paper
        elevation={0}
        sx={{
          p: 2.5,
          mb: 3,
          borderRadius: "14px",
          border: `1px solid ${financials.balanceDue > 0 ? "#FCA5A5" : "#A7F3D0"}`,
          backgroundColor: financials.balanceDue > 0 ? "#FFF5F5" : "#F0FDF4",
        }}
      >
        <Grid container spacing={2} alignItems="center">
          <Grid size={{ xs: 12, md: 3 }}>
            <Stack sx={{ alignItems: "center" }} direction="row" spacing={1.5} >
              <Box
                sx={{
                  p: 1,
                  borderRadius: "8px",
                  backgroundColor: financials.balanceDue > 0 ? "#FEE2E2" : "#DCFCE7",
                }}
              >
                <ReceiptLongIcon sx={{ color: financials.balanceDue > 0 ? "#DC2626" : "#16A34A" }} />
              </Box>
              <Box>
                <Typography sx={{ fontSize: "0.72rem", fontWeight: 800, color: "#111827", textTransform: "uppercase" }}>
                  Payment Clearance Gate
                </Typography>
                <Typography variant="subtitle2" sx={{ fontWeight: 800, color: "#111827" }}>
                  {financials.balanceDue > 0 ? "Commercial Hold" : "Payment Cleared (100%)"}
                </Typography>
              </Box>
            </Stack>
          </Grid>

          <Grid size={{ xs: 6, sm: 3, md: 2 }}>
            <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>Total Amount</Typography>
            <Typography variant="body1" sx={{ fontWeight: 800, color: "#111827" }}>
              ₹{financials.contractValue.toLocaleString("en-IN")}
            </Typography>
          </Grid>

          <Grid size={{ xs: 6, sm: 3, md: 2 }}>
            <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>Paid</Typography>
            <Typography variant="body1" sx={{ fontWeight: 800, color: "#16A34A" }}>
              ₹{financials.amountPaid.toLocaleString("en-IN")}
            </Typography>
          </Grid>

          <Grid size={{ xs: 6, sm: 3, md: 2 }}>
            <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>Balance</Typography>
            <Typography
              variant="body1"
              sx={{
                fontWeight: 800,
                color: financials.balanceDue > 0 ? "#DC2626" : "#16A34A",
              }}
            >
              ₹{financials.balanceDue.toLocaleString("en-IN")}
            </Typography>
          </Grid>

          <Grid size={{ xs: 12, md: 4 }} sx={{ textAlign: { xs: "left", md: "right" } }}>
            <Stack sx={{ justifyContent: { xs: "flex-start", md: "flex-end" }, alignItems: "center" }} direction="row" spacing={1}  >
              <Chip
                icon={financials.balanceDue > 0 ? <WarningAmberIcon /> : <CheckCircleIcon />}
                label={financials.balanceDue > 0 ? `₹${financials.balanceDue.toLocaleString("en-IN")} Pending` : "Cleared for Handover"}
                size="small"
                sx={{
                  fontWeight: 800,
                  backgroundColor: financials.balanceDue > 0 ? "#FEE2E2" : "#DCFCE7",
                  color: financials.balanceDue > 0 ? "#991B1B" : "#166534",
                }}
              />
              <Button
                variant="outlined"
                size="small"
                onClick={handleOpenPaymentDialog}
                sx={{
                  textTransform: "none",
                  fontWeight: 700,
                  fontSize: "0.75rem",
                  borderColor: "#2563EB",
                  color: "#2563EB",
                  bgcolor: "#EFF6FF",
                  "&:hover": { bgcolor: "#DBEAFE", borderColor: "#1D4ED8" },
                }}
              >
                Add Payment
              </Button>
            </Stack>
          </Grid>
        </Grid>

        {financials.balanceDue > 0 ? (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={handleOpenPaymentDialog} sx={{ fontWeight: 800, textTransform: "none" }}>
                Collect Payment
              </Button>
            }
            sx={{
              mt: 1.5,
              py: 0.8,
              fontSize: "0.82rem",
              fontWeight: 600,
              border: "1px solid #FCA5A5",
              backgroundColor: "#FEF2F2",
            }}
          >
            <strong>⚠️ Payment Pending:</strong> Handover cannot be completed, and warranty cards are not given, until full payment is received. Balance: <strong>₹{financials.balanceDue.toLocaleString("en-IN")}</strong>.
          </Alert>
        ) : (
          <Alert
            severity="success"
            sx={{
              mt: 1.5,
              py: 0.5,
              fontSize: "0.8rem",
              fontWeight: 600,
              border: "1px solid #BBF7D0",
              backgroundColor: "#F0FDF4",
            }}
          >
            ✓ 100% Commercial Clearance Approved: Full project cost has been received. Project is commercially eligible for official document handover and signoff.
          </Alert>
        )}
      </Paper>

      {/* CORE 4-TIER GRANULAR WARRANTY MATRIX */}
      <Box sx={{ mb: 3 }}>
        <Typography
          sx={{
            fontSize: "0.8rem",
            fontWeight: 800,
            color: "#111827",
            textTransform: "uppercase",
            letterSpacing: "0.04em",
            mb: 1.5,
          }}
        >
          Warranty (starts {formatDate(formData.warranty_start_date)})
        </Typography>

        <Grid container spacing={2}>
          {/* PV MODULE WARRANTY */}
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Paper
              elevation={0}
              sx={{
                p: 2,
                borderRadius: "12px",
                border: `1px solid ${COLORS.border}`,
                backgroundColor: COLORS.cardBg,
                height: "100%",
                borderTop: "4px solid #3B82F6",
              }}
            >
              <Stack direction="row" spacing={1}  sx={{alignItems: "center",  mb: 1 }}>
                <SolarPowerIcon sx={{ color: "#2563EB", fontSize: 20 }} />
                <Typography sx={{ fontWeight: 800, fontSize: "0.85rem", color: "#111827" }}>
                  Solar PV Modules
                </Typography>
              </Stack>
              <Typography sx={{ fontSize: "1.2rem", fontWeight: 900, color: "#111827" }}>
                {formData.module_warranty_years} Years
              </Typography>
              <Typography sx={{ fontSize: "0.72rem", color: "#111827", mb: 1 }}>
                Linear Degradation Performance Warranty
              </Typography>
              <Divider sx={{ my: 1 }} />
              <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                Valid Until:{" "}
                <strong style={{ color: COLORS.textPrimary }}>
                  {formatDate(formData.module_warranty_end)}
                </strong>
              </Typography>
            </Paper>
          </Grid>

          {/* INVERTER WARRANTY */}
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Paper
              elevation={0}
              sx={{
                p: 2,
                borderRadius: "12px",
                border: `1px solid ${COLORS.border}`,
                backgroundColor: COLORS.cardBg,
                height: "100%",
                borderTop: "4px solid #F59E0B",
              }}
            >
              <Stack direction="row" spacing={1}  sx={{alignItems: "center",  mb: 1 }}>
                <ElectricBoltIcon sx={{ color: "#D97706", fontSize: 20 }} />
                <Typography sx={{ fontWeight: 800, fontSize: "0.85rem", color: "#111827" }}>
                  Grid Inverter
                </Typography>
              </Stack>
              <Typography sx={{ fontSize: "1.2rem", fontWeight: 900, color: "#111827" }}>
                {formData.inverter_warranty_years} Years
              </Typography>
              <Typography sx={{ fontSize: "0.72rem", color: "#111827", mb: 1 }}>
                Manufacturer Replacement Warranty
              </Typography>
              <Divider sx={{ my: 1 }} />
              <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                Valid Until:{" "}
                <strong style={{ color: COLORS.textPrimary }}>
                  {formatDate(formData.inverter_warranty_end)}
                </strong>
              </Typography>
            </Paper>
          </Grid>

          {/* WORKMANSHIP WARRANTY */}
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Paper
              elevation={0}
              sx={{
                p: 2,
                borderRadius: "12px",
                border: `1px solid ${COLORS.border}`,
                backgroundColor: COLORS.cardBg,
                height: "100%",
                borderTop: "4px solid #10B981",
              }}
            >
              <Stack direction="row" spacing={1}  sx={{alignItems: "center",  mb: 1 }}>
                <BuildIcon sx={{ color: "#059669", fontSize: 20 }} />
                <Typography sx={{ fontWeight: 800, fontSize: "0.85rem", color: "#111827" }}>
                  EPC Workmanship
                </Typography>
              </Stack>
              <Typography sx={{ fontSize: "1.2rem", fontWeight: 900, color: "#111827" }}>
                {formData.workmanship_warranty_years} Years
              </Typography>
              <Typography sx={{ fontSize: "0.72rem", color: "#111827", mb: 1 }}>
                Structure, Fasteners & Waterproofing
              </Typography>
              <Divider sx={{ my: 1 }} />
              <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                Valid Until:{" "}
                <strong style={{ color: COLORS.textPrimary }}>
                  {formatDate(formData.workmanship_warranty_end)}
                </strong>
              </Typography>
            </Paper>
          </Grid>

          {/* AMC MAINTENANCE */}
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Paper
              elevation={0}
              sx={{
                p: 2,
                borderRadius: "12px",
                border: `1px solid ${COLORS.border}`,
                backgroundColor: COLORS.cardBg,
                height: "100%",
                borderTop: "4px solid #8B5CF6",
              }}
            >
              <Stack direction="row" spacing={1}  sx={{alignItems: "center",  mb: 1 }}>
                <SupportAgentIcon sx={{ color: "#7C3AED", fontSize: 20 }} />
                <Typography sx={{ fontWeight: 800, fontSize: "0.85rem", color: "#111827" }}>
                  Free Service
                </Typography>
              </Stack>
              <Typography sx={{ fontSize: "1.2rem", fontWeight: 900, color: "#111827" }}>
                {formData.amc_warranty_years} Year free service period
              </Typography>
              <Typography sx={{ fontSize: "0.72rem", color: "#111827", mb: 1 }}>
                Confirm included visits and services in the agreed handover terms.
              </Typography>
              <Divider sx={{ my: 1 }} />
              <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                Valid Until:{" "}
                <strong style={{ color: COLORS.textPrimary }}>
                  {formatDate(formData.amc_warranty_end)}
                </strong>
              </Typography>
            </Paper>
          </Grid>
        </Grid>
      </Box>

      {/* TWO COLUMN GRID: ONBOARDING & DOSSIER */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        {/* LEFT COLUMN: CUSTOMER ONBOARDING & APP DEMO */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper
            elevation={0}
            sx={{
              p: 2.5,
              borderRadius: "14px",
              border: `1px solid ${COLORS.border}`,
              backgroundColor: COLORS.cardBg,
              height: "100%",
            }}
          >
            <Stack direction="row" spacing={1.5}  sx={{alignItems: "center",  mb: 2 }}>
              <SchoolIcon sx={{ color: COLORS.primary }} />
              <Typography variant="subtitle1" sx={{ fontWeight: 800, color: "#111827" }}>
                Training and App
              </Typography>
            </Stack>

            <Stack spacing={2}>
              <Box
                sx={{
                  p: 1.5,
                  borderRadius: "10px",
                  border: `1px solid ${COLORS.border}`,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Box>
                  <Typography sx={{ fontSize: "0.85rem", fontWeight: 700, color: "#111827" }}>
                    Plant Operations & Safety Briefing
                  </Typography>
                  <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                    Inverter shutoff, trip sequence, generation meter check
                  </Typography>
                </Box>
                <Chip
                  label={formData.training_completed || "Pending"}
                  size="small"
                  sx={{
                    fontWeight: 800,
                    fontSize: "0.72rem",
                    backgroundColor: formData.training_completed === "Completed" ? "#DEF7EC" : "#FEF08A",
                    color: formData.training_completed === "Completed" ? "#03543F" : "#713F12",
                  }}
                />
              </Box>

              <Box
                sx={{
                  p: 1.5,
                  borderRadius: "10px",
                  border: `1px solid ${COLORS.border}`,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Box>
                  <Typography sx={{ fontSize: "0.85rem", fontWeight: 700, color: "#111827" }}>
                    Mobile Monitoring App Walkthrough
                  </Typography>
                  <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                    Daily kWh graph, real-time kW output, carbon offset stats
                  </Typography>
                </Box>
                <Chip
                  label={formData.app_demo_completed || "Pending"}
                  size="small"
                  sx={{
                    fontWeight: 800,
                    fontSize: "0.72rem",
                    backgroundColor: formData.app_demo_completed === "Completed" ? "#DEF7EC" : "#FEF08A",
                    color: formData.app_demo_completed === "Completed" ? "#03543F" : "#713F12",
                  }}
                />
              </Box>

              <Grid container spacing={1.5}>
                <Grid size={6}>
                  <Box sx={{ p: 1.5, borderRadius: "8px", backgroundColor: "#F8FAFC", border: `1px solid ${COLORS.border}` }}>
                    <Typography sx={{ fontSize: "0.7rem", color: "#111827" }}>App Access Shared</Typography>
                    <Typography sx={{ fontSize: "0.85rem", fontWeight: 800, color: formData.monitoring_app_access_shared ? "#16A34A" : "#DC2626" }}>
                      {formData.monitoring_app_access_shared ? "Yes (Shared on WhatsApp)" : "No"}
                    </Typography>
                  </Box>
                </Grid>

                <Grid size={6}>
                  <Box sx={{ p: 1.5, borderRadius: "8px", backgroundColor: "#F8FAFC", border: `1px solid ${COLORS.border}` }}>
                    <Typography sx={{ fontSize: "0.7rem", color: "#111827" }}>Emergency Helpline</Typography>
                    <Typography sx={{ fontSize: "0.85rem", fontWeight: 800, color: formData.emergency_contact_given ? "#16A34A" : "#DC2626" }}>
                      {formData.emergency_contact_given ? "Yes (Sticker Pasted)" : "No"}
                    </Typography>
                  </Box>
                </Grid>

                <Grid size={6}>
                  <Box sx={{ p: 1.5, borderRadius: "8px", backgroundColor: "#F8FAFC", border: `1px solid ${COLORS.border}` }}>
                    <Typography sx={{ fontSize: "0.7rem", color: "#111827" }}>Handover Date</Typography>
                    <Typography sx={{ fontSize: "0.85rem", fontWeight: 800, color: "#111827" }}>
                      {formatDate(formData.handover_date)}
                    </Typography>
                  </Box>
                </Grid>

                <Grid size={6}>
                  <Box sx={{ p: 1.5, borderRadius: "8px", backgroundColor: "#F8FAFC", border: `1px solid ${COLORS.border}` }}>
                    <Typography sx={{ fontSize: "0.7rem", color: "#111827" }}>1st Scheduled Service Due</Typography>
                    <Typography sx={{ fontSize: "0.85rem", fontWeight: 800, color: "#2563EB" }}>
                      {formatDate(formData.first_service_due_date)}
                    </Typography>
                  </Box>
                </Grid>
              </Grid>

              <Box sx={{ p: 1.5, borderRadius: "8px", backgroundColor: "#F8FAFC", border: `1px solid ${COLORS.border}` }}>
                <Typography sx={{ fontSize: "0.7rem", color: "#111827" }}>Handover Done By</Typography>
                <Typography sx={{ fontSize: "0.85rem", fontWeight: 800, color: "#111827" }}>
                  {formData.handover_manager || ""}
                </Typography>
              </Box>
            </Stack>
          </Paper>
        </Grid>

        {/* RIGHT COLUMN: STATUTORY DOCUMENT DOSSIER */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper
            elevation={0}
            sx={{
              p: 2.5,
              borderRadius: "14px",
              border: `1px solid ${COLORS.border}`,
              backgroundColor: COLORS.cardBg,
              height: "100%",
            }}
          >
            <Stack direction="row" spacing={1.5}  sx={{alignItems: "center",  mb: 2 }}>
              <PictureAsPdfIcon sx={{ color: "#DC2626" }} />
              <Typography variant="subtitle1" sx={{ fontWeight: 800, color: "#111827" }}>
                Documents Given to Customer
              </Typography>
            </Stack>

            <Stack spacing={1.2}>
              {formData.documents_pack_checklist.map((doc) => (
                <Box
                  key={doc.id}
                  sx={{
                    p: 1.2,
                    borderRadius: "8px",
                    border: `1px solid ${COLORS.border}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    backgroundColor: doc.checked ? "#F0FDF4" : "#FFFFFF",
                  }}
                >
                  <Stack sx={{ alignItems: "center" }} direction="row" spacing={1} >
                    {doc.checked ? (
                      <CheckCircleIcon sx={{ color: "#16A34A", fontSize: 18 }} />
                    ) : (
                      <WarningAmberIcon sx={{ color: "#F59E0B", fontSize: 18 }} />
                    )}
                    <Typography
                      sx={{
                        fontSize: "0.8rem",
                        fontWeight: 600,
                        color: doc.checked ? COLORS.textPrimary : COLORS.textMuted,
                      }}
                    >
                      {doc.label}
                    </Typography>
                  </Stack>
                  <Chip
                    label={doc.checked ? "Delivered" : "Pending"}
                    size="small"
                    sx={{
                      fontSize: "0.68rem",
                      fontWeight: 800,
                      height: 20,
                      backgroundColor: doc.checked ? "#DCFCE7" : "#FEE2E2",
                      color: doc.checked ? "#166534" : "#991B1B",
                    }}
                  />
                </Box>
              ))}
            </Stack>
          </Paper>
        </Grid>
      </Grid>

      {/* BOTTOM SECTION: DIGITAL SIGNOFF & CUSTOMER FEEDBACK */}
      <Paper
        elevation={0}
        sx={{
          p: 2.5,
          borderRadius: "14px",
          border: `1px solid ${COLORS.border}`,
          backgroundColor: COLORS.cardBg,
        }}
      >
        <Grid container spacing={3}>
          {/* SIGNATURE & EVIDENCE */}
          <Grid size={{ xs: 12, md: 6 }}>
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
              Customer Sign-Off
            </Typography>

            <Stack spacing={1.8}>
              <Box
                sx={{
                  p: 1.5,
                  borderRadius: "10px",
                  border: `1px solid ${COLORS.border}`,
                  backgroundColor: formData.customer_signature ? "#F0FDF4" : "#FEF3C7",
                }}
              >
                <Stack sx={{ justifyContent: "space-between", alignItems: "center" }} direction="row"  >
                  <Box>
                    <Typography sx={{ fontSize: "0.85rem", fontWeight: 800, color: "#111827" }}>
                      Customer acceptance record
                    </Typography>
                    <Typography sx={{ fontSize: "0.72rem", color: "#111827" }}>
                      Signatory: {formData.signature_signatory_name || "Customer"}{formData.signature_phone ? ` (${formData.signature_phone})` : ""}
                    </Typography>
                  </Box>
                  <Chip
                    icon={formData.customer_signature ? <VerifiedIcon /> : <WarningAmberIcon />}
                    label={formData.customer_signature ? "Acceptance recorded" : "Acceptance pending"}
                    size="small"
                    sx={{
                      fontWeight: 800,
                      backgroundColor: formData.customer_signature ? "#DEF7EC" : "#FEF08A",
                      color: formData.customer_signature ? "#03543F" : "#713F12",
                    }}
                  />
                </Stack>
              </Box>



              <Typography sx={{ fontSize: "0.75rem", color: "#111827" }}>
                Overall handover: {activeStatus}. Sign-off is recorded but does not stop Handover. Training, app demo and full payment complete Handover.
              </Typography>
              <Grid container spacing={1.5}>
                {formData.signed_docket_url?.trim() && (
                <Grid size={{ xs: 12, sm: formData.handover_photo_url?.trim() ? 6 : 12 }}>
                  <Button
                    fullWidth
                    variant="outlined"
                    startIcon={<PictureAsPdfIcon sx={{ color: "#DC2626" }} />}
                    endIcon={<OpenInNewIcon sx={{ fontSize: 14 }} />}
                    href={formData.signed_docket_url}
                    target="_blank"
                    rel="noreferrer"
                    sx={{
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      textTransform: "none",
                      color: COLORS.primary,
                      borderColor: COLORS.border,
                      py: 1,
                    }}
                  >
                    View Signed Docket
                  </Button>
                </Grid>
                )}
                {formData.handover_photo_url?.trim() && (
                <Grid size={{ xs: 12, sm: formData.signed_docket_url?.trim() ? 6 : 12 }}>
                  <Button
                    fullWidth
                    variant="outlined"
                    startIcon={<PhotoCameraIcon sx={{ color: "#2563EB" }} />}
                    endIcon={<OpenInNewIcon sx={{ fontSize: 14 }} />}
                    href={formData.handover_photo_url}
                    target="_blank"
                    rel="noreferrer"
                    sx={{
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      textTransform: "none",
                      color: COLORS.primary,
                      borderColor: COLORS.border,
                      py: 1,
                    }}
                  >
                    View Plant Photo
                  </Button>
                </Grid>
                )}
              </Grid>
            </Stack>
          </Grid>

          {/* CUSTOMER SATISFACTION & VERIFIED REVIEW (NON-EDITABLE) */}

        </Grid>
      </Paper>

      {/* RECORD / UPDATE PAYMENT DIALOG */}
      <Dialog
        open={paymentDialogOpen}
        onClose={() => !updatingPayment && setPaymentDialogOpen(false)}
        maxWidth="sm"
        fullWidth
        PaperProps={{ sx: { borderRadius: "14px" } }}
      >
        <Box component="form" onSubmit={handleSavePayment}>
          <DialogTitle sx={{ fontWeight: 800, fontSize: "1.1rem", color: COLORS.textPrimary, pb: 1 }}>
            💳 Record / Update Handover Payment
          </DialogTitle>
          <DialogContent dividers sx={{ pt: 2 }}>
            <Alert severity="info" sx={{ mb: 2, fontSize: "0.8rem" }}>
              Record the customer payment received. Full payment is needed to complete Handover.
            </Alert>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Total Contract Amount (₹) *"
                  required
                  value={paymentFormData.contract_value}
                  onChange={(e) => setPaymentFormData({ ...paymentFormData, contract_value: e.target.value })}
                  InputProps={{
                    startAdornment: <Typography sx={{ fontSize: "0.85rem", color: "#111827", mr: 0.5 }}>₹</Typography>,
                  }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Amount Received So Far (₹)"
                  value={paymentFormData.amount_paid}
                  onChange={(e) => setPaymentFormData({ ...paymentFormData, amount_paid: e.target.value })}
                  InputProps={{
                    startAdornment: <Typography sx={{ fontSize: "0.85rem", color: "#111827", mr: 0.5 }}>₹</Typography>,
                  }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="New Collection Received Today (₹)"
                  placeholder="e.g. 50000"
                  value={paymentFormData.new_collection}
                  onChange={(e) => setPaymentFormData({ ...paymentFormData, new_collection: e.target.value })}
                  InputProps={{
                    startAdornment: <Typography sx={{ fontSize: "0.85rem", color: "#111827", mr: 0.5 }}>₹</Typography>,
                  }}
                  helperText="Enter additional payment collected now"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Payment Mode"
                  select
                  SelectProps={{ native: true }}
                  value={paymentFormData.payment_mode}
                  onChange={(e) => setPaymentFormData({ ...paymentFormData, payment_mode: e.target.value })}
                >
                  <option value="Bank Transfer (NEFT/RTGS)">Bank Transfer (NEFT/RTGS)</option>
                  <option value="UPI / QR">UPI / QR</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Cash">Cash</option>
                  <option value="Direct Online Gateway">Direct Online Gateway</option>
                </TextField>
              </Grid>
              <Grid size={12}>
                <TextField
                  fullWidth
                  size="small"
                  label="UTR / Cheque No / Reference Notes"
                  placeholder="e.g. UTR12345678, HDFC Cheque #004521"
                  value={paymentFormData.payment_ref}
                  onChange={(e) => setPaymentFormData({ ...paymentFormData, payment_ref: e.target.value })}
                />
              </Grid>
              <Grid size={12}>
                <Paper elevation={0} sx={{ p: 1.5, bgcolor: "#F8FAFC", border: "1px dashed #CBD5E1", borderRadius: "8px" }}>
                  <Stack sx={{ justifyContent: "space-between", alignItems: "center" }} direction="row"  >
                    <Typography sx={{ fontSize: "0.82rem", color: "#111827" }}>Net Balance After Collection:</Typography>
                    <Typography
                      sx={{
                        fontSize: "1rem",
                        fontWeight: 900,
                        color:
                          Math.max(
                            0,
                            (Number(paymentFormData.contract_value) || 0) -
                            ((Number(paymentFormData.amount_paid) || 0) + (Number(paymentFormData.new_collection) || 0))
                          ) === 0
                            ? "#16A34A"
                            : "#DC2626",
                      }}
                    >
                      ₹{Math.max(
                        0,
                        (Number(paymentFormData.contract_value) || 0) -
                        ((Number(paymentFormData.amount_paid) || 0) + (Number(paymentFormData.new_collection) || 0))
                      ).toLocaleString("en-IN")}
                    </Typography>
                  </Stack>
                </Paper>
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setPaymentDialogOpen(false)} disabled={updatingPayment} sx={{ textTransform: "none", color: COLORS.textSecondary }}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={updatingPayment}
              sx={{ textTransform: "none", fontWeight: 700, bgcolor: COLORS.primary, "&:hover": { bgcolor: COLORS.primaryHover } }}
            >
              {updatingPayment ? "Saving Payment..." : "Save & Sync Payment"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* FULL EDIT HANDOVER MODAL (SPACIOUS maxWidth="md" - NO SQUISHED TEXTAREAS) */}
      <Dialog
        open={dialogOpen}
        onClose={() => !saving && setDialogOpen(false)}
        maxWidth="md"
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
          Handover Details
          <IconButton size="small" onClick={() => setDialogOpen(false)} disabled={saving}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers sx={{ borderColor: COLORS.border, py: 2.5 }}>
          <Stack spacing={3}>
            {/* SECTION 1: MILESTONE DATES & HANDOVER PERSONNEL */}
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
                Handover Dates
              </Typography>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <Typography sx={{ fontSize: "0.78rem", fontWeight: 700, color: "#111827", mb: 0.6 }}>
                    Handover Date *
                  </Typography>
                  <TextField
                    fullWidth
                    size="small"
                    type="date"
                    required
                    value={formData.handover_date}
                    helperText="Confirm that final inspection is complete before handover"
                    onChange={(e) => handleHandoverDateChange(e.target.value)}
                  />
                </Grid>

                <Grid size={{ xs: 12, sm: 4 }}>
                  <Typography sx={{ fontSize: "0.78rem", fontWeight: 700, color: "#111827", mb: 0.6 }}>
                    Warranty Start Date *
                  </Typography>
                  <TextField
                    fullWidth
                    size="small"
                    type="date"
                    required
                    value={formData.warranty_start_date}
                    helperText="Must be on or after Handover Date"
                    onChange={(e) => handleWarrantyStartDateChange(e.target.value)}
                  />
                </Grid>

                <Grid size={{ xs: 12, sm: 4 }}>
                  <Typography sx={{ fontSize: "0.78rem", fontWeight: 700, color: "#111827", mb: 0.6 }}>
                    First Service Date
                  </Typography>
                  <TextField
                    fullWidth
                    size="small"
                    type="date"
                    value={formData.first_service_due_date}
                    helperText="Auto 90 days after Handover"
                    onChange={(e) => setFormData({ ...formData, first_service_due_date: e.target.value })}
                  />
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel id="handover-manager-label">Handover Done By *</InputLabel>
                    <Select
                      labelId="handover-manager-label"
                      label="Handover Done By *"
                      value={formData.handover_manager}
                      onChange={(e) => setFormData({ ...formData, handover_manager: e.target.value })}
                    >
                      <MenuItem value="Vikram Rathore (Project Lead)">Vikram Rathore (Project Lead)</MenuItem>
                      <MenuItem value="Rakesh Singh Shekhawat (QC Engineer)">Rakesh Singh Shekhawat (QC Engineer)</MenuItem>
                      <MenuItem value="Adtiya Sethi (Super Admin)">Adtiya Sethi (Super Admin)</MenuItem>
                      <MenuItem value="Harshit (Project Manager)">Harshit (Project Manager)</MenuItem>
                      <MenuItem value="Amit Verma (Site Supervisor)">Amit Verma (Site Supervisor)</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel id="handover-status-label">Handover Status *</InputLabel>
                    <Select
                      labelId="handover-status-label"
                      label="Handover Status *"
                      value={formData.handover_status}
                      onChange={(e) => setFormData({ ...formData, handover_status: e.target.value })}
                    >
                      <MenuItem value="Pending">Pending</MenuItem>
                      <MenuItem value="In Progress">In Progress</MenuItem>
                      <MenuItem value="Completed" disabled={!canCompleteHandover}>
                        Completed {
                          financials.balanceDue > 0
                            ? `(Blocked: ₹${financials.balanceDue.toLocaleString("en-IN")} Pending)`
                            : (!canCompleteHandover ? "(Training or app demo pending)" : "")
                        }
                      </MenuItem>
                      <MenuItem value="On Hold">On Hold</MenuItem>
                    </Select>
                    {!canCompleteHandover && (
                      <FormHelperText sx={{ color: financials.balanceDue > 0 ? "#DC2626" : "#D97706", fontWeight: 600 }}>
                        {financials.balanceDue > 0
                          ? `⚠️ Commercial Hold: 100% Payment required before marking Completed (₹${financials.balanceDue.toLocaleString("en-IN")} pending).`
                          : `Still pending: ${[formData.training_completed!=="Completed"&&"plant training",formData.app_demo_completed!=="Completed"&&"app demo"].filter(Boolean).join(", ")}.`}
                      </FormHelperText>
                    )}
                  </FormControl>
                </Grid>
              </Grid>
            </Box>

            <Divider />

            {/* SECTION 2: CUSTOMER TRAINING & MOBILE APP ONBOARDING */}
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
                Customer Training and App
              </Typography>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel id="training-label">Plant Training Given *</InputLabel>
                    <Select
                      labelId="training-label"
                      label="Plant Training Given *"
                      value={formData.training_completed}
                      onChange={(e) => setFormData({ ...formData, training_completed: e.target.value })}
                    >
                      <MenuItem value="">-- Select Status --</MenuItem>
                      <MenuItem value="Completed">Completed</MenuItem>
                      <MenuItem value="Partial">Partial</MenuItem>
                      <MenuItem value="Pending">Pending</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel id="app-demo-label">App Demo Given *</InputLabel>
                    <Select
                      labelId="app-demo-label"
                      label="App Demo Given *"
                      value={formData.app_demo_completed}
                      onChange={(e) => setFormData({ ...formData, app_demo_completed: e.target.value })}
                    >
                      <MenuItem value="">-- Select Status --</MenuItem>
                      <MenuItem value="Completed">Completed</MenuItem>
                      <MenuItem value="Partial">Partial</MenuItem>
                      <MenuItem value="Pending">Pending</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel id="app-cred-label">App Login Given?</InputLabel>
                    <Select
                      labelId="app-cred-label"
                      label="App Login Given?"
                      value={formData.monitoring_app_access_shared}
                      onChange={(e) => setFormData({ ...formData, monitoring_app_access_shared: e.target.value })}
                    >
                      <MenuItem value={1}>Yes (Credentials handed over)</MenuItem>
                      <MenuItem value={0}>No (Pending setup)</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel id="emergency-label">Helpline Sticker Pasted?</InputLabel>
                    <Select
                      labelId="emergency-label"
                      label="Helpline Sticker Pasted?"
                      value={formData.emergency_contact_given}
                      onChange={(e) => setFormData({ ...formData, emergency_contact_given: e.target.value })}
                    >
                      <MenuItem value={1}>Yes (Pasted on Inverter)</MenuItem>
                      <MenuItem value={0}>No</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
              </Grid>
            </Box>

            <Divider />

            {/* SECTION 3: GRANULAR 4-TIER WARRANTY MATRIX */}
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
                Warranty Period
              </Typography>
              <Grid container spacing={2}>
                <Grid size={{ xs: 6, sm: 3 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Solar Panels (years)"
                    value={formData.module_warranty_years}
                    onChange={(e) => {
                      const yrs = e.target.value;
                      setFormData({
                        ...formData,
                        module_warranty_years: yrs,
                        module_warranty_end: addYearsToDate(formData.warranty_start_date, yrs),
                      });
                    }}
                  />
                  <Typography sx={{ fontSize: "0.7rem", color: "#111827", mt: 0.5 }}>
                    Expires: {formatDate(formData.module_warranty_end)}
                  </Typography>
                </Grid>

                <Grid size={{ xs: 6, sm: 3 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Inverter (years)"
                    value={formData.inverter_warranty_years}
                    onChange={(e) => {
                      const yrs = e.target.value;
                      setFormData({
                        ...formData,
                        inverter_warranty_years: yrs,
                        inverter_warranty_end: addYearsToDate(formData.warranty_start_date, yrs),
                      });
                    }}
                  />
                  <Typography sx={{ fontSize: "0.7rem", color: "#111827", mt: 0.5 }}>
                    Expires: {formatDate(formData.inverter_warranty_end)}
                  </Typography>
                </Grid>

                <Grid size={{ xs: 6, sm: 3 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Installation Work (years)"
                    value={formData.workmanship_warranty_years}
                    onChange={(e) => {
                      const yrs = e.target.value;
                      setFormData({
                        ...formData,
                        workmanship_warranty_years: yrs,
                        workmanship_warranty_end: addYearsToDate(formData.warranty_start_date, yrs),
                      });
                    }}
                  />
                  <Typography sx={{ fontSize: "0.7rem", color: "#111827", mt: 0.5 }}>
                    Expires: {formatDate(formData.workmanship_warranty_end)}
                  </Typography>
                </Grid>

                <Grid size={{ xs: 6, sm: 3 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Free Service (years)"
                    value={formData.amc_warranty_years}
                    onChange={(e) => {
                      const yrs = e.target.value;
                      setFormData({
                        ...formData,
                        amc_warranty_years: yrs,
                        amc_warranty_end: addYearsToDate(formData.warranty_start_date, yrs),
                      });
                    }}
                  />
                  <Typography sx={{ fontSize: "0.7rem", color: "#111827", mt: 0.5 }}>
                    Expires: {formatDate(formData.amc_warranty_end)}
                  </Typography>
                </Grid>
              </Grid>
            </Box>

            <Divider />

            {/* SECTION 4: STATUTORY DOCUMENT DOSSIER CHECKLIST */}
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
                Documents Given to Customer
              </Typography>
              <Grid container spacing={1}>
                {formData.documents_pack_checklist.map((doc) => (
                  <Grid size={{ xs: 12, sm: 6 }} key={doc.id}>
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={doc.checked}
                          onChange={() => handleToggleChecklist(doc.id)}
                          size="small"
                          sx={{ color: COLORS.secondary, "&.Mui-checked": { color: COLORS.secondary } }}
                        />
                      }
                      label={
                        <Typography sx={{ fontSize: "0.82rem", fontWeight: 600, color: "#111827" }}>
                          {doc.label}
                        </Typography>
                      }
                    />
                  </Grid>
                ))}
              </Grid>
            </Box>

            <Divider />

            {/* SECTION 5: CUSTOMER SIGNOFF & EVIDENCE LINKS */}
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
                Customer Sign-Off
              </Typography>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel id="cust-sig-label">Customer Signed? *</InputLabel>
                    <Select
                      labelId="cust-sig-label"
                      label="Customer Signed? *"
                      value={formData.customer_signature}
                      onChange={(e) => setFormData({ ...formData, customer_signature: Number(e.target.value) })}
                    >
                      <MenuItem value={1}>Yes</MenuItem>
                      <MenuItem value={0}>No (Pending Signoff)</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>

                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Name of Person Who Signed"
                    value={formData.signature_signatory_name}
                    onChange={(e) => setFormData({ ...formData, signature_signatory_name: e.target.value })}
                  />
                </Grid>

                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Phone Number"
                    value={formData.signature_phone}
                    onChange={(e) => setFormData({ ...formData, signature_phone: e.target.value })}
                  />
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Signed Paper (link)"
                    placeholder="https://.../docket.pdf"
                    value={formData.signed_docket_url}
                    onChange={(e) => setFormData({ ...formData, signed_docket_url: e.target.value })}
                  />
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Handover Photo (link)"
                    placeholder="https://.../customer_handover.jpg"
                    value={formData.handover_photo_url}
                    onChange={(e) => setFormData({ ...formData, handover_photo_url: e.target.value })}
                  />
                </Grid>

                {/* Customer Signature Capture (Draw or Upload) */}

              </Grid>
            </Box>

            <Divider />

            {/* SECTION 6: CUSTOMER REVIEW LINK & NON-EDITABLE VERIFIED SUBMISSION */}

          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button
            onClick={() => setDialogOpen(false)}
            disabled={saving}
            sx={{ textTransform: "none", fontWeight: 600, color: COLORS.textSecondary }}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={handleSave}
            disabled={saving}
            sx={{
              textTransform: "none",
              fontWeight: 700,
              backgroundColor: COLORS.primary,
              px: 3,
              "&:hover": { backgroundColor: "#020617" },
            }}
          >
            {saving ? <CircularProgress size={20} sx={{ color: "#FFF" }} /> : "Save Handover Details"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
