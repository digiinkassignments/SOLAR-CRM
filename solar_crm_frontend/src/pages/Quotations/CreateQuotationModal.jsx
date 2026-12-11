import QuotationGstControls, { useQuotationGstPreview } from './QuotationGstControls';
import QuotationEquipmentFields, { equipmentIssue } from './QuotationEquipmentFields';
import QuotationBomReview, { seedBom, bomRows, bomIssue } from './QuotationBomReview';
import QuotationTurnkeyScope from './QuotationTurnkeyScope';
import { useAuth } from '../../context/AuthContext';
import QuotationPaymentSchedule from './QuotationPaymentSchedule';
import { solarTax } from "../../utils/solarTax";
import { Component, useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Typography,
  Box,
  MenuItem,
  InputAdornment,
  IconButton,
  Stack,
  Alert,
  Paper,
  Chip,
  Tabs,
  Tab,
  Divider,
  Tooltip,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import PictureAsPdfOutlinedIcon from "@mui/icons-material/PictureAsPdfOutlined";
import DeleteOutlineIcon from "@mui/icons-material/Delete";
import AddIcon from "@mui/icons-material/Add";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import PersonOutlinedIcon from "@mui/icons-material/PersonOutlined";
import SolarPowerIcon from "@mui/icons-material/SolarPower";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import FactCheckOutlinedIcon from "@mui/icons-material/FactCheckOutlined";
import CurrencyRupeeIcon from "@mui/icons-material/CurrencyRupee";
import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";

import api from "../../api/axios";
import toast from "react-hot-toast";
import { getStockItems } from "../../services/stockService";

const currency = (val) =>
  "₹ " +
  new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(val) || 0);

const STANDARD_SOLAR_TERMS = `1. 25-Year linear performance warranty on Solar PV Modules.
2. 5-Year comprehensive on-site warranty on Solar Inverter and Balance of System (BOS).
3. Payment terms: 20% advance booking, 70% before material dispatch, 10% after commissioning.
4. Net-metering approval and bi-directional meter installation are subject to DISCOM timelines.
5. Offer rates are valid for 30 days from the proposal date.`;

const STANDARD_SOLAR_SCOPE = `Turnkey supply, civil foundation / structure erection, ACDB/DCDB wiring, dual earthing pits, lightning arrestor installation, inverter synchronisation, testing, and complete DISCOM net-metering liaisoning.`;

const CAPACITY_PRESETS = [3, 5, 8, 10, 15];

const QuotationDialog = ({
  open,
  onClose,
  calcData = null,
  leadData = null,
  onQuotationCreated = null,
}) => {
  const [activeTab, setActiveTab] = useState(0);
  const [loading, setLoading] = useState(false);
  const [leadsList, setLeadsList] = useState([]);
  const [selectedLeadId, setSelectedLeadId] = useState(leadData?.id || "");

  // Customer Details
  const [customerName, setCustomerName] = useState(leadData?.customer_name || "");
  const [customerEmail, setCustomerEmail] = useState(leadData?.email || "");
  const [customerPhone, setCustomerPhone] = useState(
    leadData?.mobile_number || leadData?.phone || ""
  );
  const [customerAddress, setCustomerAddress] = useState(leadData?.address || "");
  const [city, setCity] = useState(leadData?.city || "");
  const [state, setState] = useState(leadData?.state || calcData?.state || "");
  const [pincode, setPincode] = useState(leadData?.pincode || "");

  const [stateValues, setStateValues] = useState([]);
  useEffect(() => { if(open) api.get('/calculator/state-values').then(r => setStateValues(r.data.data || [])).catch(() => toast.error('Could not load state generation values')); }, [open]);
  const generationRow = stateValues.find(r => r.state.toLowerCase() === state.trim().toLowerCase());
  const nationalRow = stateValues.find(r => r.state === 'National default');
  const generationYield = generationRow?.units_per_kw_year ?? nationalRow?.units_per_kw_year;
  // Technical Specs
  const [systemCapacityKw, setSystemCapacityKw] = useState(
    calcData?.actual_dc_kw || calcData?.structured?.system?.actual_dc_kw || calcData?.recommended_kw || Number(leadData?.required_kw) || ""
  );
  const [systemType, setSystemType] = useState("On-Grid");
  const [panelBrand, setPanelBrand] = useState(
    calcData?.structured?.system?.panel_brand || ""
  );
  const [panelType, setPanelType] = useState(
    calcData?.structured?.system?.panel_model || ""
  );
  const [inverterBrand, setInverterBrand] = useState(
    calcData?.structured?.system?.inverter_brand || ""
  );
  const [structureType, setStructureType] = useState("");
  const [bom, setBom] = useState(null);
  const [residentialGst, setResidentialGst] = useState(null);
  const [equipment, setEquipment] = useState({ panel_model: calcData?.structured?.system?.panel_model || '', panel_wattage_wp: calcData?.panel_wattage || '', panel_count: calcData?.panel_count || '', panel_dcr: '', inverter_model: '', inverter_capacity_kw: calcData?.inverter_kw || '', inverter_phase: calcData?.connection_phase ? (calcData.connection_phase === 'Single Phase' ? 'single' : 'three') : '', structure_remarks: '' });

  // Commercial / Pricing
  const [gstMode, setGstMode] = useState("solar_composite");
  const { user: gstUser } = useAuth();
  const [customerType, setCustomerType] = useState(leadData?.solar_requirement || calcData?.property_type || calcData?.customer_type || '');
  const [gstOverride, setGstOverride] = useState(false);
  const [gstOverrideValue, setGstOverrideValue] = useState(true);
  const [saveDraft, setSaveDraft] = useState(false);
  const [gstOffReason, setGstOffReason] = useState("");
  const [discountAmount, setDiscountAmount] = useState("");
  const [subsidyAmount, setSubsidyAmount] = useState(
    calcData?.subsidy_amount || ""
  );

  // Line items
  const [stockItems, setStockItems] = useState([]);
  const [lineItems, setLineItems] = useState(() => [
    {
      name: leadData || calcData ? "Solar EPC System" : "",
      description:
        leadData || calcData
          ? "Supply, installation and net-metering commissioning of rooftop solar system"
          : "",
      unit: "System",
      quantity: 1,
      unit_price:
        leadData?.quotation_amount ||
        calcData?.gross_cost ||
        (leadData?.required_kw ? Math.round(leadData.required_kw * 50000) : ""),
      gst_rate: "",
      hsn_code: "",
      stock_item_id: null,
    },
  ]);

  // Validity & Terms
  const [validUntil, setValidUntil] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().split("T")[0];
  });
  const [quotationNotes, setQuotationNotes] = useState("");
  const [terms, setTerms] = useState("");
  const [paymentSchedule, setPaymentSchedule] = useState([]);

  // Post-creation State
  const [createdQuotation, setCreatedQuotation] = useState(null);

  // Fetch leads and stock catalog on open
  useEffect(() => {
    if (!open) return;
    let active = true;
    api
      .get("/leads?limit=150")
      .then((res) => {
        if (active && res.data?.success) setLeadsList(Array.isArray(res.data.data) ? res.data.data : []);
      })
      .catch(() => {
        if (active) setLeadsList([]);
      });

    getStockItems({ page: 1, limit: 200, sort_by: "name", sort_order: "ASC" })
      .then((res) => {
        if (active) setStockItems(Array.isArray(res?.data) ? res.data : []);
      })
      .catch(() => {
        if (active) setStockItems([]);
      });

    return () => {
      active = false;
    };
  }, [open]);

  const selectableLeads = useMemo(() => {
    if (leadData?.id && !leadsList.some((l) => String(l.id) === String(leadData.id))) {
      return [leadData, ...leadsList];
    }
    return leadsList;
  }, [leadData, leadsList]);

  const handleLeadSelect = (leadId) => {
    setSelectedLeadId(leadId);
    const lead = selectableLeads.find((l) => String(l.id) === String(leadId));
    if (lead) {
      setCustomerType(lead.solar_requirement || "");setResidentialGst(null);
      setCustomerName(lead.customer_name || "");
      setCustomerEmail(lead.email || "");
      setCustomerPhone(lead.mobile_number || lead.phone || "");
      setCustomerAddress(lead.address || "");
      setCity(lead.city || "");
      setState(lead.state || "");
      setPincode(lead.pincode || "");
      if (lead.required_kw) {
        setSystemCapacityKw(Number(lead.required_kw));
        // Auto-recommend subsidy for residential sizes
        if (!subsidyAmount) {
          const kw = Number(lead.required_kw);
          if (kw <= 1) setSubsidyAmount(30000);
          else if (kw <= 2) setSubsidyAmount(60000);
          else setSubsidyAmount(78000);
        }
      }
    }
  };

  // Quick capacity picker helper
  const handleSelectCapacity = (kw) => {
    setSystemCapacityKw(kw);
    // If unit price is empty, suggest default ~₹50,000/kW
    if (lineItems.length === 1 && (!lineItems[0].unit_price || lineItems[0].unit_price === "")) {
      updateLine(0, "unit_price", Math.round(kw * 50000));
      if (!lineItems[0].name) {
        updateLine(0, "name", `${kw} kW Rooftop Solar System`);
      }
    }
    // Auto suggest central subsidy under PM Surya Ghar
    if (!subsidyAmount || subsidyAmount === 0) {
      if (kw <= 1) setSubsidyAmount(30000);
      else if (kw <= 2) setSubsidyAmount(60000);
      else setSubsidyAmount(78000);
    }
  };

  // Line item manipulation
  const updateLine = (idx, key, value) => {
    setLineItems((items) =>
      items.map((item, i) => (i === idx ? { ...item, [key]: value } : item))
    );
  };

  const selectStock = (index, stockId) => {
    const stock = stockItems.find((s) => String(s.id) === String(stockId));
    if (!stock) {
      updateLine(index, "stock_item_id", null);
      return;
    }
    setLineItems((items) =>
      items.map((item, i) =>
        i === index
          ? {
              ...item,
              stock_item_id: stock.id,
              name: stock.name,
              description: stock.description || "",
              item_code: stock.item_code,
              unit: stock.unit || "Piece",
              unit_price: Number(stock.unit_price) || 0,
              gst_rate: String(stock.gst_rate ?? ""),
              hsn_code: stock.hsn_code || "",
            }
          : item
      )
    );
  };

  // Financial Calculations
  const itemSubtotal = useMemo(() => {
    return lineItems.reduce((sum, item) => {
      const q = Math.max(0, Number(item.quantity) || 0);
      const p = Math.max(0, Number(item.unit_price) || 0);
      return sum + Math.round(q * p * 100) / 100;
    }, 0);
  }, [lineItems]);

  const effectiveDiscount = Math.min(
    itemSubtotal,
    Math.max(0, Number(discountAmount) || 0)
  );
  const subtotalBeforeGst = Math.max(0, itemSubtotal - effectiveDiscount);
  const gstPreview = useQuotationGstPreview(open, {
    customer_type: customerType, gst_mode: gstMode, base_price: itemSubtotal,
    structure_installation_cost: 0, discount_amount: effectiveDiscount,
    subsidy_amount: Number(subsidyAmount || 0), line_items: lineItems,
    ...(customerType === 'Residential' ? {gst_applicable: residentialGst ?? false} : gstOverride ? { gst_override: gstOverrideValue, gst_override_reason: gstOffReason } : {}),
  });
  const gstApplicable = gstPreview.data?.policy?.gst_applicable ?? (customerType !== 'Residential' || Boolean(residentialGst));
  const tax = gstPreview.data?.tax || { gst: 0, total: subtotalBeforeGst, goodsValue: 0, serviceValue: 0, goodsTax: 0, serviceTax: 0 };
  const gstAmount = gstPreview.data?.gstAmount ?? 0;
  const totalAmount = gstPreview.data?.totalAmount ?? subtotalBeforeGst;
  const netPayable = gstPreview.data?.netPayableAmount ?? totalAmount;

  // Validation
  const validateCurrentTab = (tab) => {
    if (tab === 0) {
      if (!customerType) { toast.error("Choose the customer type in Pricing & GST."); return false; }
      if (!customerName.trim()) {
        toast.error("Please enter the customer name.");
        return false;
      }
      if (!customerPhone.trim()) {
        toast.error("Please enter the customer's phone number.");
        return false;
      }
      if (!systemCapacityKw || Number(systemCapacityKw) <= 0) {
        toast.error("Please enter a valid solar system capacity in kW.");
        return false;
      }
    } else if (tab === 1) {
      if (!lineItems.length) {
        toast.error("Please add at least one line item.");
        return false;
      }
      for (let i = 0; i < lineItems.length; i++) {
        const item = lineItems[i];
        if (!item.name.trim()) {
          toast.error(`Please provide a name for Item #${i + 1}.`);
          return false;
        }
        if (Number(item.quantity) <= 0) {
          toast.error(`Quantity for Item #${i + 1} must be greater than 0.`);
          return false;
        }
      if (gstApplicable && gstMode === "itemised" && (item.gst_rate === "" || item.gst_rate === undefined)) {
          toast.error(`Please enter a GST % for Item #${i + 1} or switch to Composite GST.`);
          return false;
        }
      }
    }
    return true;
  };

  const handleNextTab = () => {
    if (validateCurrentTab(activeTab)) {
      setActiveTab((prev) => Math.min(prev + 1, 2));
    }
  };

  const equipmentValue = { ...equipment, system_capacity_kw: systemCapacityKw, system_type: systemType, panel_brand: panelBrand, panel_type: panelType, inverter_brand: inverterBrand, structure_type: structureType };
  const handleSubmit = async () => {
    const bomLines = bom ?? seedBom(equipmentValue);
    const reviewIssue = bomIssue(equipmentValue, bomLines, null, saveDraft);
    if (reviewIssue) { toast.error(reviewIssue); setActiveTab(2); return; }
    const issue = equipmentIssue({ ...equipment, system_capacity_kw: systemCapacityKw }, saveDraft);
    if (issue) { toast.error(issue); setActiveTab(0); return; }
    if (!validateCurrentTab(0) || !validateCurrentTab(1)) {
      return;
    }

    if (gstPreview.pending || !gstPreview.data || gstPreview.error) { toast.error(gstPreview.error || "Wait for GST calculation."); return; }
    setLoading(true);
    try {
      const payload = {
        lead_id: selectedLeadId || null,
        calculation_id: calcData?.id || null,
        customer_type: customerType,
        status: saveDraft ? "Draft" : "Sent",
        ...(customerType === 'Residential' ? {gst_applicable: residentialGst ?? false} : gstOverride ? { gst_override: gstOverrideValue, gst_override_reason: gstOffReason } : {}),
        customer_name: customerName.trim(),
        customer_email: customerEmail.trim(),
        customer_phone: customerPhone.trim(),
        customer_address: customerAddress.trim(),
        city: city.trim(),
        state: state.trim(),
        pincode: pincode.trim(),
        system_capacity_kw: Number(systemCapacityKw),
        system_type: systemType,
        panel_brand: panelBrand.trim(),
        panel_type: panelType.trim(),
        ...equipment,
        bom_lines: bomRows(bomLines),
        inverter_brand: inverterBrand.trim(),
        structure_type: structureType.trim(),
        base_price: itemSubtotal,
        structure_installation_cost: 0,
        gst_mode: gstApplicable ? gstMode : "none",

        gst_rate: subtotalBeforeGst
          ? Number(((gstAmount / subtotalBeforeGst) * 100).toFixed(2))
          : 0,
        discount_amount: effectiveDiscount,
        line_items: lineItems.map(
          ({
            name,
            description,
            unit,
            quantity,
            unit_price,
            gst_rate,
            hsn_code,
            item_code,
            stock_item_id,
          }) => ({
            name: name.trim(),
            description: description?.trim() || "",
            unit: unit?.trim() || "Piece",
            quantity: Number(quantity),
            unit_price: Number(unit_price),
            gst_rate: Number(gst_rate || 0),
            hsn_code: hsn_code?.trim() || "",
            item_code: item_code?.trim() || "",
            stock_item_id: stock_item_id || null,
          })
        ),
        valid_until: validUntil || null,
        terms_and_conditions: terms.trim(),
        payment_schedule: paymentSchedule,
        notes: quotationNotes.trim(),
        subsidy_amount: Number(subsidyAmount || 0),
        monthly_bill: calcData?.monthly_bill || undefined,
        tariff_rate: calcData?.tariff_rate || undefined,
      };

      const res = await api.post("/quotations", payload);
      if (res.data?.success) {
        toast.success(res.data.message || "Quotation generated successfully!");
        const completeQuotationData = {
          ...res.data.data,
          customer_name: res.data.data?.customer_name || customerName.trim(),
          customer_phone: res.data.data?.customer_phone || customerPhone.trim(),
          customer_email: res.data.data?.customer_email || customerEmail.trim(),
          system_capacity_kw: res.data.data?.system_capacity_kw || Number(systemCapacityKw) || 0,
          system_type: res.data.data?.system_type || systemType || "Solar",
          total_amount: Number(res.data.data?.total_amount ?? totalAmount),
          subsidy_amount: res.data.data?.subsidy_amount != null ? Number(res.data.data.subsidy_amount) : Number(subsidyAmount || 0),
          net_payable_amount: Number(res.data.data?.net_payable_amount ?? res.data.data?.total_amount ?? netPayable),
        };
        setCreatedQuotation(completeQuotationData);
        if (onQuotationCreated) {
          onQuotationCreated(completeQuotationData);
        }
      }
    } catch (err) {
      console.error("Create quotation error:", err);
      toast.error(err.response?.data?.message || "Failed to create quotation");
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPublicLink = () => {
    if (!createdQuotation?.public_token) return;
    const fullUrl = `${window.location.origin}/quote/${createdQuotation.public_token}`;
    navigator.clipboard.writeText(fullUrl);
    toast.success("Public quotation link copied to clipboard!");
  };

  const handleShareWhatsApp = () => {
    if (!createdQuotation) return;
    const name = createdQuotation.customer_name || customerName.trim() || "Customer";
    const phone = (createdQuotation.customer_phone || customerPhone || "").replace(/[^0-9]/g, "");
    const formattedPhone = phone.length === 10 ? `91${phone}` : phone;
    const publicUrl = `${window.location.origin}/quote/${createdQuotation.public_token || createdQuotation.id}`;
    const capacity = createdQuotation.system_capacity_kw || Number(systemCapacityKw) || 0;
    const sysType = createdQuotation.system_type || systemType || "Solar";
    const totalCost = Number(createdQuotation.total_amount ?? createdQuotation.net_payable_amount ?? netPayable) || 0;
    const subsidy = Number(createdQuotation.subsidy_amount) || Number(subsidyAmount) || 0;
    const netPayable = totalCost;

    const msg = `Hello ${name},\n\nHere is your official solar energy proposal for ${capacity} kW ${sysType} System.\n\n⚡ Proposal Details:\n• System Capacity: ${capacity} kW\n• Total Project Cost: ₹${Math.round(totalCost).toLocaleString("en-IN")}\n• Estimated subsidy (information only): ₹${Math.round(subsidy).toLocaleString("en-IN")}\n• Quotation total payable: ₹${Math.round(netPayable).toLocaleString("en-IN")}\n\n📄 View Full Proposal & Download PDF:\n${publicUrl}\n\nRegards,\nSolar Energy Team`;
    window.open(
      `https://api.whatsapp.com/send?phone=${formattedPhone}&text=${encodeURIComponent(
        msg
      )}`,
      "_blank"
    );
  };

  const handleCloseDialog = () => {
    setCreatedQuotation(null);
    setActiveTab(0);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!loading) handleCloseDialog();
      }}
      maxWidth={false}
      fullWidth
      aria-labelledby="create-quotation-title"
      slotProps={{
        paper: {
          sx: {
            m: { xs: 1, sm: 2.5 },
            width: "calc(100% - 32px)",
            maxWidth: "1100px !important",
            height: "auto",
            maxHeight: "calc(100dvh - 32px)",
            borderRadius: { xs: "12px", sm: "16px" },
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            boxShadow: "0 25px 50px -12px rgba(15, 23, 42, 0.25)",
            '& .MuiButton-root': { minHeight: '34px !important', height: 'auto', fontSize: '12px !important', lineHeight: 1.4, py: '.5rem !important', px: '1rem !important', borderRadius: '8px', boxShadow: 'none', whiteSpace: 'normal' },
            '& .MuiIconButton-root': { width: 32, height: 32 },
            '& .MuiFormControl-root': { minWidth: 0 },
            '& .MuiInputBase-root:not(.MuiInputBase-multiline)': { height: 40, minHeight: '40px !important' },
            '& .MuiInputBase-root': { fontSize: '13px !important' },
            '& .MuiInputLabel-root': { fontSize: '12px !important', fontWeight: 600 },
            '& .MuiFormHelperText-root': { fontSize: 11 },
            '& .MuiTableContainer-root': { maxWidth: '100%', overflowX: 'auto' },
            '& .MuiAlert-root': { fontSize: 12, minWidth: 0 },

          },
        },
      }}
    >
      {/* HEADER */}
      <DialogTitle
        component="div"
        sx={{
          px: { xs: 1.75, sm: 2.5 },
          py: 1.5,
          borderBottom: "1px solid #E2E8F0",
          bgcolor: "#FFFFFF",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 2,
        }}
      >
        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ minWidth: 0 }}>
          <Box
            sx={{
              display: "grid",
              placeItems: "center",
              width: 36,
              height: 36,
              flexShrink: 0,
              bgcolor: "#EFF6FF",
              color: "#005BAC",
              borderRadius: "12px",
              border: "1px solid #BFDBFE",
            }}
          >
            <DescriptionOutlinedIcon />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography
              id="create-quotation-title"
              component="h1"
              sx={{
                fontSize: { xs: "1rem", sm: "1.125rem" },
                color: "#0F172A",
                fontWeight: 800,
                letterSpacing: "-0.02em",
                lineHeight: 1.25,
              }}
            >
              {createdQuotation ? "Quotation Generated!" : "Create Solar Quotation"}
            </Typography>
            <Typography sx={{ color: "#64748B", fontSize: "0.78rem", mt: 0.2 }}>
              {createdQuotation
                ? `Proposal #${createdQuotation.quotation_number} is ready to view, download and share.`
                : "Customer details, pricing and scope in three steps."}
            </Typography>
          </Box>
        </Stack>

        <IconButton
          aria-label="Close"
          disabled={loading}
          onClick={handleCloseDialog}
          sx={{
            flexShrink: 0,
            color: "#64748B",
            bgcolor: "#F8FAFC",
            border: "1px solid #E2E8F0",
            borderRadius: "10px",
            "&:hover": { bgcolor: "#F1F5F9" },
          }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      {/* STEP NAVIGATION TABS (Shown when not in success view) */}
      {!createdQuotation && (
        <Box
          sx={{
            px: { xs: 1, sm: 2 },
            bgcolor: "#FFFFFF",
            borderBottom: "1px solid #E2E8F0",
          }}
        >
          <Tabs
            value={activeTab}
            onChange={(_, val) => setActiveTab(val)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              minHeight: 42,
              "& .MuiTab-root": {
                textTransform: "none",
                fontWeight: 700,
                fontSize: "0.75rem",
                minHeight: 42,
                px: { xs: 1.25, sm: 2 },
                color: "#64748B",
                "&.Mui-selected": {
                  color: "#005BAC",
                },
              },
              "& .MuiTabs-indicator": {
                backgroundColor: "#005BAC",
                height: 3,
                borderRadius: "3px 3px 0 0",
              },
            }}
          >
            <Tab
              icon={<PersonOutlinedIcon sx={{ fontSize: "1.1rem" }} />}
              iconPosition="start"
              label="1. Customer & System"
            />
            <Tab
              icon={<ReceiptLongIcon sx={{ fontSize: "1.1rem" }} />}
              iconPosition="start"
              label="2. Pricing & Items"
            />
            <Tab
              icon={<FactCheckOutlinedIcon sx={{ fontSize: "1.1rem" }} />}
              iconPosition="start"
              label="3. Scope & Terms"
            />
          </Tabs>
        </Box>
      )}

      {/* BODY CONTENT */}
      <DialogContent
        sx={{
          p: { xs: 1.25, sm: 2 },
          bgcolor: "#F8FAFC",
          overflowY: "auto",
          minHeight: 0,
          "& .MuiOutlinedInput-root": {
            borderRadius: "8px",
            bgcolor: "#FFFFFF",
            fontSize: "0.86rem",
          },
          "& .MuiInputLabel-root": { fontSize: "0.84rem" },
          "& .MuiOutlinedInput-notchedOutline": { borderColor: "#CBD5E1" },
          "& .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline": {
            borderColor: "#94A3B8",
          },
        }}
      >
        {createdQuotation ? (
          /* ================= SUCCESS STATE ================= */
          <Paper
            elevation={0}
            sx={{
              maxWidth: 680,
              mx: "auto",
              my: { xs: 2, sm: 4 },
              p: { xs: 3, sm: 4 },
              border: "1px solid #E2E8F0",
              borderRadius: "16px",
              textAlign: "center",
              bgcolor: "#FFFFFF",
              boxShadow: "0 10px 25px -5px rgba(0,0,0,0.05)",
            }}
          >
            <Box
              sx={{
                width: 72,
                height: 72,
                borderRadius: "50%",
                bgcolor: "#DCFCE7",
                color: "#16A34A",
                display: "grid",
                placeItems: "center",
                mx: "auto",
                mb: 2,
              }}
            >
              <CheckCircleOutlinedIcon sx={{ fontSize: 42 }} />
            </Box>

            <Typography
              component="h2"
              sx={{ fontSize: "1.35rem", fontWeight: 800, color: "#0F172A" }}
            >
              Solar Proposal Created Successfully!
            </Typography>

            <Chip
              label={`Quotation No: ${createdQuotation.quotation_number}`}
              sx={{
                mt: 1,
                mb: 2.5,
                fontWeight: 750,
                fontSize: "0.75rem",
                bgcolor: "#EFF6FF",
                color: "#005BAC",
                border: "1px solid #BFDBFE",
              }}
            />

            {/* Proposal Key Metrics Card */}
            <Box
              sx={{
                p: 2,
                mb: 3,
                borderRadius: "12px",
                bgcolor: "#F8FAFC",
                border: "1px solid #E2E8F0",
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
                gap: 2,
                textAlign: "left",
              }}
            >
              <Box>
                <Typography sx={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>
                  Customer
                </Typography>
                <Typography sx={{ fontSize: "0.88rem", color: "#0F172A", fontWeight: 750 }}>
                  {createdQuotation.customer_name}
                </Typography>
                <Typography sx={{ fontSize: "0.75rem", color: "#64748B" }}>
                  {createdQuotation.customer_phone}
                </Typography>
              </Box>

              <Box>
                <Typography sx={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>
                  System Spec
                </Typography>
                <Typography sx={{ fontSize: "0.88rem", color: "#0F172A", fontWeight: 750 }}>
                  {createdQuotation.system_capacity_kw} kW {createdQuotation.system_type}
                </Typography>
                <Typography sx={{ fontSize: "0.75rem", color: "#64748B" }}>
                  {createdQuotation.panel_brand || "Standard Panels"}
                </Typography>
              </Box>

              <Box>
                <Typography sx={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>
                  Net Payable
                </Typography>
                <Typography sx={{ fontSize: "1.05rem", color: "#16A34A", fontWeight: 800 }}>
                  {currency(
                    createdQuotation.total_amount ?? createdQuotation.net_payable_amount
                  )}
                </Typography>
                {createdQuotation.subsidy_amount > 0 && (
                  <Typography sx={{ fontSize: "0.72rem", color: "#005BAC" }}>
                    Estimated subsidy: {currency(createdQuotation.subsidy_amount)} (information only)
                  </Typography>
                )}
              </Box>
            </Box>

            {/* Public Link Box */}
            <Box
              sx={{
                p: 2,
                border: "1px dashed #CBD5E1",
                borderRadius: "10px",
                bgcolor: "#F8FAFC",
                mb: 3,
                textAlign: "left",
              }}
            >
              <Typography
                sx={{
                  color: "#64748B",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  mb: 0.5,
                }}
              >
                Customer Live Web Proposal Link
              </Typography>
              <Typography
                sx={{
                  color: "#005BAC",
                  fontSize: "0.82rem",
                  fontWeight: 600,
                  wordBreak: "break-all",
                }}
              >
                {window.location.origin}/quote/{createdQuotation.public_token}
              </Typography>
            </Box>

            {/* Actions Grid */}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)" },
                gap: 1.5,
              }}
            >
              <Button
                variant="contained"
                startIcon={<WhatsAppIcon />}
                onClick={handleShareWhatsApp}
                sx={{
                  bgcolor: "#16A34A",
                  color: "#FFFFFF",
                  fontWeight: 750,
                  py: 1.2,
                  "&:hover": { bgcolor: "#15803D" },
                }}
              >
                Share on WhatsApp
              </Button>

              <Button
                variant="contained"
                startIcon={<OpenInNewIcon />}
                onClick={() =>
                  window.open(
                    `/quote/${createdQuotation.public_token}`,
                    "_blank",
                    "noopener,noreferrer"
                  )
                }
                sx={{
                  bgcolor: "#0F172A",
                  color: "#FFFFFF",
                  fontWeight: 750,
                  py: 1.2,
                  "&:hover": { bgcolor: "#1E293B" },
                }}
              >
                View Customer Proposal
              </Button>

              <Button
                variant="outlined"
                startIcon={<PictureAsPdfOutlinedIcon />}
                onClick={() =>
                  window.open(
                    `/quote/${createdQuotation.public_token}?download=true`,
                    "_blank",
                    "noopener,noreferrer"
                  )
                }
                sx={{
                  borderColor: "#CBD5E1",
                  color: "#0F172A",
                  fontWeight: 700,
                  py: 1.1,
                }}
              >
                Download PDF Proposal
              </Button>

              <Button
                variant="outlined"
                startIcon={<ContentCopyIcon />}
                onClick={handleCopyPublicLink}
                sx={{
                  borderColor: "#CBD5E1",
                  color: "#475569",
                  fontWeight: 700,
                  py: 1.1,
                }}
              >
                Copy Link
              </Button>
            </Box>
          </Paper>
        ) : (
          /* ================= MAIN 2-COLUMN WIZARD ================= */
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "minmax(0,1fr)", md: "minmax(0,1fr) 280px" },
              gap: { xs: 1.5, md: 2 },
              alignItems: "start",
            }}
          >
            {/* LEFT COLUMN: ACTIVE STEP FORM */}
            <Box sx={{ minWidth: 0 }}>
              {/* TAB 0: CUSTOMER & SOLAR SYSTEM */}
              {activeTab === 0 && <TextField select required fullWidth label="Customer type" value={customerType} onChange={event => {setCustomerType(event.target.value);setResidentialGst(null);}} sx={{ mb: 2 }}>
                {['Residential','Commercial','Industrial'].map(type => <MenuItem key={type} value={type}>{type}</MenuItem>)}
              </TextField>}
              {activeTab === 0 && (
                <Stack spacing={1.75}>
                  {/* Customer Information Card */}
                  <Paper
                    elevation={0}
                    sx={{
                      p: { xs: 1.5, sm: 2 },
                      borderRadius: "14px",
                      border: "1px solid #E2E8F0",
                      bgcolor: "#FFFFFF",
                    }}
                  >
                    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 2 }}>
                      <Box
                        sx={{
                          width: 32,
                          height: 32,
                          borderRadius: "8px",
                          bgcolor: "#F1F5F9",
                          color: "#005BAC",
                          display: "grid",
                          placeItems: "center",
                        }}
                      >
                        <PersonOutlinedIcon fontSize="small" />
                      </Box>
                      <Box>
                        <Typography sx={{ fontWeight: 800, fontSize: "0.84rem", color: "#0F172A" }}>
                          Customer & Location Information
                        </Typography>
                        <Typography sx={{ fontSize: "0.75rem", color: "#64748B" }}>
                          Link an existing CRM lead or enter customer contact details
                        </Typography>
                      </Box>
                    </Stack>

                    <Stack spacing={2}>
                      <TextField
                        select
                        fullWidth
                        size="small"
                        label="Link Existing Lead (Optional)"
                        value={selectedLeadId}
                        onChange={(e) => handleLeadSelect(e.target.value)}
                        slotProps={{
                          select: {
                            displayEmpty: true,
                            MenuProps: { PaperProps: { sx: { maxHeight: 300 } } },
                          },
                        }}
                      >
                        <MenuItem value="">
                          <em>None · Standalone / Direct Customer Quotation</em>
                        </MenuItem>
                        {selectableLeads.map((l) => (
                          <MenuItem key={l.id} value={l.id}>
                            <strong>{l.customer_name}</strong> &nbsp;—&nbsp;{" "}
                            {l.mobile_number || l.phone || "No phone"} &nbsp;
                            {l.required_kw ? `(${l.required_kw} kW)` : ""}
                          </MenuItem>
                        ))}
                      </TextField>

                      <Box
                        sx={{
                          display: "grid",
                          gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                          gap: 2,
                        }}
                      >
                        <TextField
                          required
                          fullWidth
                          size="small"
                          label="Customer Full Name *"
                          placeholder="e.g. Ramesh Kumar"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                        />
                        <TextField
                          required
                          fullWidth
                          size="small"
                          label="Mobile Number *"
                          type="tel"
                          placeholder="e.g. 9876543210"
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                        />
                      </Box>

                      <TextField
                        fullWidth
                        size="small"
                        label="Email Address (Optional)"
                        type="email"
                        placeholder="e.g. ramesh@example.com"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                      />

                      <TextField
                        fullWidth
                        size="small"
                        multiline
                        minRows={2}
                        label="Site / Installation Address"
                        placeholder="e.g. 124, Sunrise Enclave, Sector 5"
                        value={customerAddress}
                        onChange={(e) => setCustomerAddress(e.target.value)}
                      />

                      <Box
                        sx={{
                          display: "grid",
                          gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
                          gap: 1.5,
                        }}
                      >
                        <TextField
                          fullWidth
                          size="small"
                          label="City"
                          placeholder="e.g. Jaipur"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                        />
                        <TextField
                          fullWidth
                          size="small"
                          label="State"
                          placeholder="e.g. Rajasthan"
                          value={state}
                          onChange={(e) => setState(e.target.value)}
                        />
                        <TextField
                          fullWidth
                          size="small"
                          label="PIN Code"
                          placeholder="e.g. 302021"
                          value={pincode}
                          onChange={(e) => setPincode(e.target.value)}
                        />
                      </Box>
                    </Stack>
                  </Paper>

                  {/* Solar System Specs Card */}
                  <Paper
                    elevation={0}
                    sx={{
                      p: { xs: 1.5, sm: 2 },
                      borderRadius: "14px",
                      border: "1px solid #E2E8F0",
                      bgcolor: "#FFFFFF",
                    }}
                  >
                    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 2 }}>
                      <Box
                        sx={{
                          width: 32,
                          height: 32,
                          borderRadius: "8px",
                          bgcolor: "#FEF3C7",
                          color: "#D97706",
                          display: "grid",
                          placeItems: "center",
                        }}
                      >
                        <SolarPowerIcon fontSize="small" />
                      </Box>
                      <Box>
                        <Typography sx={{ fontWeight: 800, fontSize: "0.84rem", color: "#0F172A" }}>
                          Solar System Specifications
                        </Typography>
                        <Typography sx={{ fontSize: "0.75rem", color: "#64748B" }}>
                          Proposed system capacity, equipment brands and structure type
                        </Typography>
                      </Box>
                    </Stack>

                    <Stack spacing={2.25}>
                      {/* Capacity with Quick Chips */}
                      <Box>
                        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 0.75 }}>
                          <Typography sx={{ fontSize: "0.82rem", fontWeight: 750, color: "#0F172A" }}>
                            System Capacity (kW) *
                          </Typography>
                          <Typography sx={{ fontSize: "0.73rem", color: "#64748B" }}>
                            Quick preset options:
                          </Typography>
                        </Box>

                        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 1.25 }}>
                          {CAPACITY_PRESETS.map((kw) => (
                            <Chip
                              key={kw}
                              clickable
                              size="small"
                              label={`${kw} kW`}
                              onClick={() => handleSelectCapacity(kw)}
                              variant={Number(systemCapacityKw) === kw ? "filled" : "outlined"}
                              sx={{
                                fontWeight: 700,
                                fontSize: "0.76rem",
                                bgcolor:
                                  Number(systemCapacityKw) === kw ? "#005BAC" : "#F8FAFC",
                                color:
                                  Number(systemCapacityKw) === kw ? "#FFFFFF" : "#334155",
                                borderColor: "#CBD5E1",
                                "&:hover": { bgcolor: "#005BAC", color: "#FFFFFF" },
                              }}
                            />
                          ))}
                        </Box>

                        <TextField
                          required
                          fullWidth
                          size="small"
                          type="number"
                          placeholder="e.g. 5.0"
                          value={systemCapacityKw}
                          onChange={(e) =>
                            setSystemCapacityKw(
                              e.target.value === "" ? "" : Number(e.target.value)
                            )
                          }
                          slotProps={{
                            input: {
                              endAdornment: (
                                <InputAdornment position="end">
                                  <strong>kW</strong>
                                </InputAdornment>
                              ),
                            },
                          }}
                          helperText={`Estimated generation: ${generationYield ?? "Loading..."} units/year per kW for ${state || "National default"}${!generationRow?.units_per_kw_year ? " (National default used)" : ""}. ${generationRow?.source || nationalRow?.source || ""}`}
                        />
                      </Box>

                      {/* System Type */}
                      <Box
                        sx={{
                          display: "grid",
                          gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                          gap: 2,
                        }}
                      >
                        <TextField
                          select
                          fullWidth
                          size="small"
                          label="System Configuration"
                          value={systemType}
                          onChange={(e) => setSystemType(e.target.value)}
                        >
                          <MenuItem value="On-Grid">On-Grid (Grid-Tied · Most Popular)</MenuItem>
                          <MenuItem value="Hybrid">Hybrid (Solar + Battery Storage)</MenuItem>
                          <MenuItem value="Off-Grid">Off-Grid (Standalone Battery Bank)</MenuItem>
                        </TextField>

                        <TextField
                          fullWidth
                          size="small"
                          label="Mounting Structure Type"
                          select
                          placeholder="e.g. Elevated GI High-Grade Structure"
                          value={structureType}
                          onChange={(e) => setStructureType(e.target.value)}
                        >
                          <MenuItem value="">Not specified</MenuItem>
                          {['GI hot-dip', 'Aluminium', 'Elevated', 'Other'].map(type => <MenuItem key={type} value={type}>{type}</MenuItem>)}
                        </TextField>
                      </Box>

                      {/* Equipment Brands */}
                      <Box
                        sx={{
                          display: "grid",
                          gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                          gap: 2,
                        }}
                      >
                        <TextField
                          fullWidth
                          size="small"
                          label="Solar Panel Brand"
                          placeholder="e.g. Waaree / Tata Power / Adani"
                          value={panelBrand}
                          onChange={(e) => setPanelBrand(e.target.value)}
                        />
                        <TextField
                          fullWidth
                          size="small"
                          label="Panel description (optional)"
                          placeholder="e.g. 550W Mono PERC Half-Cut DCR"
                          value={panelType}
                          onChange={(e) => setPanelType(e.target.value)}
                        />
                      </Box>

                      <TextField
                        fullWidth
                        size="small"
                        label="Solar Inverter Brand"
                        placeholder="e.g. Growatt / Solis / Sungrow 5kW Dual MPPT"
                        value={inverterBrand}
                        onChange={(e) => setInverterBrand(e.target.value)}
                      />
                      <QuotationEquipmentFields value={{ ...equipment, system_capacity_kw: systemCapacityKw }} onChange={(name, value) => setEquipment(previous => ({ ...previous, [name]: value }))} />
                    </Stack>
                  </Paper>
                </Stack>
              )}

              {/* TAB 1: PRICING, LINE ITEMS & TAX */}
              {activeTab === 1 && (
                <Stack spacing={1.75}>
                  <QuotationTurnkeyScope capacity={systemCapacityKw} base={itemSubtotal} discount={effectiveDiscount} total={netPayable} hasGst={gstApplicable} onApplyCode={code => {
                    if (lineItems.length !== 1) { toast.error('Apply a turnkey code to a single package line. Equipment classification is configured separately in BOM.'); return; }
                    setLineItems(items => items.map(item => ({ ...item, hsn_code: code })));
                  }} />
                  <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
                    <QuotationGstControls customerType={customerType} onType={value=>{setCustomerType(value);setResidentialGst(null);}} applicable={gstApplicable} onApplicable={value=>{setResidentialGst(value);setGstMode('solar_composite');}}
                      mode={gstMode} onMode={setGstMode} preview={gstPreview} isAdmin={Number(gstUser?.role_id) === 1}
                      override={gstOverride} onOverride={setGstOverride} overrideValue={gstOverrideValue}
                      onOverrideValue={setGstOverrideValue} reason={gstOffReason} onReason={setGstOffReason}
                      draft={saveDraft} onDraft={setSaveDraft} />
                  </Paper>

                  {/* Line Items Card */}
                  <Paper
                    elevation={0}
                    sx={{
                      p: { xs: 1.5, sm: 2 },
                      borderRadius: "14px",
                      border: "1px solid #E2E8F0",
                      bgcolor: "#FFFFFF",
                    }}
                  >
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      sx={{ mb: 2 }}
                    >
                      <Box>
                        <Typography sx={{ fontWeight: 800, fontSize: "0.84rem", color: "#0F172A" }}>
                          Turnkey price calculation
                        </Typography>
                        <Typography sx={{ fontSize: "0.75rem", color: "#64748B" }}>
                          One turnkey selling price; equipment quantities and makes are reviewed separately in BOM scope.
                        </Typography>
                      </Box>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<AddIcon />}
                        onClick={() =>
                          setLineItems((items) => [
                            ...items,
                            {
                              name: "",
                              description: "",
                              unit: "Piece",
                              quantity: 1,
                              unit_price: "",
                              gst_rate: "",
                              hsn_code: "",
                              stock_item_id: null,
                            },
                          ])
                        }
                        sx={{
                          borderColor: "#005BAC",
                          color: "#005BAC",
                          fontWeight: 750,
                          fontSize: "0.78rem",
                          borderRadius: "8px",
                          textTransform: "none",
                        }}
                      >
                        Add Item
                      </Button>
                    </Stack>

                    <Stack spacing={2}>
                      {lineItems.map((item, index) => (
                        <Box
                          key={`item-${index}`}
                          sx={{
                            p: 2,
                            borderRadius: "10px",
                            border: "1px solid #E2E8F0",
                            bgcolor: "#FAFAFA",
                            position: "relative",
                          }}
                        >
                          <Stack
                            direction="row"
                            justifyContent="space-between"
                            alignItems="center"
                            sx={{ mb: 1.5 }}
                          >
                            <Chip
                              label={`Item #${index + 1}`}
                              size="small"
                              sx={{
                                fontWeight: 800,
                                fontSize: "0.72rem",
                                bgcolor: "#E2E8F0",
                                color: "#1E293B",
                              }}
                            />
                            {lineItems.length > 1 && (
                              <IconButton
                                size="small"
                                onClick={() =>
                                  setLineItems((items) =>
                                    items.filter((_, i) => i !== index)
                                  )
                                }
                                sx={{ color: "#EF4444" }}
                              >
                                <DeleteOutlineIcon fontSize="small" />
                              </IconButton>
                            )}
                          </Stack>

                          {/* Inventory Auto-Fill Picker */}
                          {stockItems.length > 0 && (
                            <Box sx={{ mb: 1.5 }}>
                              <TextField
                                select
                                fullWidth
                                size="small"
                                label="Fill from Warehouse Stock (Optional)"
                                value={item.stock_item_id || ""}
                                onChange={(e) => selectStock(index, e.target.value)}
                                slotProps={{
                                  select: {
                                    displayEmpty: true,
                                    MenuProps: { PaperProps: { sx: { maxHeight: 280 } } },
                                  },
                                }}
                              >
                                <MenuItem value="">
                                  <em>None · Custom Item or Service</em>
                                </MenuItem>
                                {stockItems.map((stock) => (
                                  <MenuItem key={stock.id} value={stock.id}>
                                    {stock.name}{" "}
                                    {stock.item_code ? `(${stock.item_code})` : ""} ·{" "}
                                    {currency(stock.unit_price)}
                                  </MenuItem>
                                ))}
                              </TextField>
                            </Box>
                          )}

                          <Stack spacing={1.5}>
                            <Box
                              sx={{
                                display: "grid",
                                gridTemplateColumns: { xs: "1fr", sm: gstApplicable ? "2fr 1fr" : "1fr" },
                                gap: 1.5,
                              }}
                            >
                              <TextField
                                required
                                fullWidth
                                size="small"
                                label="Item / Service Name *"
                                placeholder="e.g. Solar EPC System / Mono PERC Panels"
                                value={item.name}
                                onChange={(e) =>
                                  updateLine(index, "name", e.target.value)
                                }
                              />
                              {gstApplicable && (<TextField
                                fullWidth
                                size="small"
                                label="HSN / SAC Code"
                                placeholder="Company-approved HSN/SAC"
                                value={item.hsn_code || ""}
                                onChange={(e) =>
                                  updateLine(index, "hsn_code", e.target.value)
                                }
                              />)}
                            </Box>

                            <TextField
                              fullWidth
                              size="small"
                              label="Description / Scope"
                              placeholder="e.g. Supply and turnkey installation of rooftop solar power plant"
                              value={item.description}
                              onChange={(e) =>
                                updateLine(index, "description", e.target.value)
                              }
                            />

                            <Box
                              sx={{
                                display: "grid",
                                gridTemplateColumns: {
                                  xs: "1fr 1fr",
                                  sm:
                                    gstApplicable && gstMode === "itemised"
                                      ? "1fr 1fr 1.5fr 1fr"
                                      : "1fr 1fr 2fr",
                                },
                                gap: 1.5,
                                alignItems: "center",
                              }}
                            >
                              <TextField
                                required
                                fullWidth
                                size="small"
                                type="number"
                                label="Quantity *"
                                placeholder="e.g. 1"
                                value={item.quantity}
                                onChange={(e) =>
                                  updateLine(index, "quantity", e.target.value)
                                }
                              />
                              <TextField
                                fullWidth
                                size="small"
                                label="Unit"
                                placeholder="e.g. System / Piece"
                                value={item.unit}
                                onChange={(e) =>
                                  updateLine(index, "unit", e.target.value)
                                }
                              />
                              <TextField
                                required
                                fullWidth
                                size="small"
                                type="number"
                                label="Unit Price (₹) *"
                                placeholder="e.g. 250000"
                                value={item.unit_price}
                                onChange={(e) =>
                                  updateLine(index, "unit_price", e.target.value)
                                }
                                slotProps={{
                                  input: {
                                    startAdornment: (
                                      <InputAdornment position="start">₹</InputAdornment>
                                    ),
                                  },
                                }}
                              />
                              {gstApplicable && gstMode === "itemised" && (
                                <TextField
                                  required
                                  fullWidth
                                  size="small"
                                  type="number"
                                  label="GST %"
                                  placeholder="e.g. 18"
                                  value={item.gst_rate}
                                  onChange={(e) =>
                                    updateLine(index, "gst_rate", e.target.value)
                                  }
                                  slotProps={{
                                    input: {
                                      endAdornment: (
                                        <InputAdornment position="end">%</InputAdornment>
                                      ),
                                    },
                                  }}
                                />
                              )}
                            </Box>

                            <Box
                              sx={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                pt: 1,
                                borderTop: "1px dashed #E2E8F0",
                              }}
                            >
                              <Typography sx={{ fontSize: "0.75rem", color: "#64748B" }}>
                                Line Total (excl. tax):
                              </Typography>
                              <Typography sx={{ fontSize: "0.9rem", fontWeight: 800, color: "#0F172A" }}>
                                {currency(
                                  (Number(item.quantity) || 0) *
                                    (Number(item.unit_price) || 0)
                                )}
                              </Typography>
                            </Box>
                          </Stack>
                        </Box>
                      ))}
                    </Stack>
                  </Paper>

                  {/* Commercial Adjustments & Subsidy Card */}
                  <Paper
                    elevation={0}
                    sx={{
                      p: { xs: 1.5, sm: 2 },
                      borderRadius: "14px",
                      border: "1px solid #E2E8F0",
                      bgcolor: "#FFFFFF",
                    }}
                  >
                    <Typography sx={{ fontWeight: 800, fontSize: "0.84rem", color: "#0F172A", mb: 0.5 }}>
                      Discounts & Government Subsidy
                    </Typography>
                    <Typography sx={{ fontSize: "0.75rem", color: "#64748B", mb: 2 }}>
                      Apply customer discounts and central PM Surya Ghar scheme benefits
                    </Typography>

                    <Stack spacing={2}>
                      <TextField
                        fullWidth
                        size="small"
                        type="number"
                        label="Special Discount (₹)"
                        placeholder="e.g. 5000"
                        value={discountAmount}
                        onChange={(e) =>
                          setDiscountAmount(
                            e.target.value === "" ? "" : Number(e.target.value)
                          )
                        }
                        slotProps={{
                          input: {
                            startAdornment: (
                              <InputAdornment position="start">₹</InputAdornment>
                            ),
                          },
                        }}
                        helperText="Discount reduces the quotation price."
                      />

                      <Box>
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            mb: 0.75,
                          }}
                        >
                          <Typography sx={{ fontSize: "0.82rem", fontWeight: 750, color: "#0F172A" }}>
                            PM Surya Ghar Govt Subsidy (₹)
                          </Typography>
                          <Typography sx={{ fontSize: "0.72rem", color: "#64748B" }}>
                            Standard National DBT:
                          </Typography>
                        </Box>

                        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 1.25 }}>
                          <Chip
                            clickable
                            size="small"
                            label="₹30,000 (1 kW)"
                            onClick={() => setSubsidyAmount(30000)}
                            sx={{
                              fontWeight: 700,
                              fontSize: "0.74rem",
                              bgcolor:
                                Number(subsidyAmount) === 30000 ? "#DCFCE7" : "#F8FAFC",
                              color:
                                Number(subsidyAmount) === 30000 ? "#15803D" : "#334155",
                              border: "1px solid #CBD5E1",
                            }}
                          />
                          <Chip
                            clickable
                            size="small"
                            label="₹60,000 (2 kW)"
                            onClick={() => setSubsidyAmount(60000)}
                            sx={{
                              fontWeight: 700,
                              fontSize: "0.74rem",
                              bgcolor:
                                Number(subsidyAmount) === 60000 ? "#DCFCE7" : "#F8FAFC",
                              color:
                                Number(subsidyAmount) === 60000 ? "#15803D" : "#334155",
                              border: "1px solid #CBD5E1",
                            }}
                          />
                          <Chip
                            clickable
                            size="small"
                            label="₹78,000 (3 kW+ Residential)"
                            onClick={() => setSubsidyAmount(78000)}
                            sx={{
                              fontWeight: 700,
                              fontSize: "0.74rem",
                              bgcolor:
                                Number(subsidyAmount) === 78000 ? "#DCFCE7" : "#F8FAFC",
                              color:
                                Number(subsidyAmount) === 78000 ? "#15803D" : "#334155",
                              border: "1px solid #CBD5E1",
                            }}
                          />
                          <Chip
                            clickable
                            size="small"
                            label="₹0 (No Subsidy)"
                            onClick={() => setSubsidyAmount("")}
                            sx={{
                              fontWeight: 700,
                              fontSize: "0.74rem",
                              bgcolor: !subsidyAmount ? "#F1F5F9" : "#F8FAFC",
                              border: "1px solid #CBD5E1",
                            }}
                          />
                        </Box>

                        <TextField
                          fullWidth
                          size="small"
                          type="number"
                          placeholder="e.g. 78000"
                          value={subsidyAmount}
                          onChange={(e) =>
                            setSubsidyAmount(
                              e.target.value === "" ? "" : Number(e.target.value)
                            )
                          }
                          slotProps={{
                            input: {
                              startAdornment: (
                                <InputAdornment position="start">₹</InputAdornment>
                              ),
                            },
                          }}
                          helperText="Direct Benefit Transfer (DBT) will be credited directly to customer's bank account."
                        />
                      </Box>
                    </Stack>
                  </Paper>
                </Stack>
              )}

              {/* TAB 2: SCOPE & TERMS */}
              {activeTab === 2 && <QuotationBomReview value={equipmentValue} rows={bom} onChange={setBom} hasGst={gstApplicable} />}
              {activeTab === 2 && (
                <Stack spacing={1.75}>
                  <Paper
                    elevation={0}
                    sx={{
                      p: { xs: 1.5, sm: 2 },
                      borderRadius: "14px",
                      border: "1px solid #E2E8F0",
                      bgcolor: "#FFFFFF",
                    }}
                  >
                    <Typography sx={{ fontWeight: 800, fontSize: "0.84rem", color: "#0F172A", mb: 0.5 }}>
                      Quotation Validity & Scope of Work
                    </Typography>
                    <Typography sx={{ fontSize: "0.75rem", color: "#64748B", mb: 2 }}>
                      Commercial conditions, warranties and DISCOM liaising scope
                    </Typography>

                    <Stack spacing={1.75}>
                      <TextField
                        fullWidth
                        size="small"
                        type="date"
                        label="Quotation Valid Until"
                        value={validUntil}
                        onChange={(e) => setValidUntil(e.target.value)}
                        slotProps={{ inputLabel: { shrink: true } }}
                      />

                      <Box>
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            mb: 0.75,
                          }}
                        >
                          <Typography sx={{ fontSize: "0.82rem", fontWeight: 750, color: "#0F172A" }}>
                            Scope of Work & Technical Notes
                          </Typography>
                          <Button
                            size="small"
                            variant="text"
                            startIcon={<AutoFixHighIcon />}
                            onClick={() => setQuotationNotes(STANDARD_SOLAR_SCOPE)}
                            sx={{
                              textTransform: "none",
                              fontSize: "0.75rem",
                              fontWeight: 700,
                              color: "#005BAC",
                            }}
                          >
                            Insert Standard Scope
                          </Button>
                        </Box>
                        <TextField
                          fullWidth
                          size="small"
                          multiline
                          minRows={3}
                          placeholder="e.g. Turnkey rooftop solar solution with DISCOM testing & documentation..."
                          value={quotationNotes}
                          onChange={(e) => setQuotationNotes(e.target.value)}
                        />
                      </Box>

                      <Box>
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            mb: 0.75,
                          }}
                        >
                          <Typography sx={{ fontSize: "0.82rem", fontWeight: 750, color: "#0F172A" }}>
                            Terms & Conditions
                          </Typography>
                          <Button
                            size="small"
                            variant="text"
                            startIcon={<AutoFixHighIcon />}
                            onClick={() => setTerms(STANDARD_SOLAR_TERMS)}
                            sx={{
                              textTransform: "none",
                              fontSize: "0.75rem",
                              fontWeight: 700,
                              color: "#005BAC",
                            }}
                          >
                            Insert Standard Solar Terms
                          </Button>
                        </Box>
                        <QuotationPaymentSchedule value={paymentSchedule} onChange={setPaymentSchedule} />
                          <TextField
                          fullWidth
                          size="small"
                          multiline
                          minRows={4}
                          placeholder="e.g. 1. 25 Years performance warranty on panels..."
                          value={terms}
                          onChange={(e) => setTerms(e.target.value)}
                        />
                      </Box>
                    </Stack>
                  </Paper>
                </Stack>
              )}
            </Box>

            {/* RIGHT COLUMN: STICKY COMMERCIAL BREAKDOWN SUMMARY */}
            <Box
              sx={{
                position: { xs: "static", md: "sticky" },
                top: 0,
              }}
            >
              <Paper
                elevation={0}
                sx={{
                  p: 1.75,
                  borderRadius: "14px",
                  border: "1px solid #CBD5E1",
                  bgcolor: "#FFFFFF",
                  boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)",
                }}
              >
                <Typography sx={{ fontWeight: 800, fontSize: "0.84rem", color: "#0F172A", mb: 0.5 }}>
                  Commercial Summary
                </Typography>
                <Typography sx={{ fontSize: "0.74rem", color: "#64748B", mb: 2 }}>
                  Live recalculation as you edit proposal
                </Typography>

                {/* Key Spec Badges */}
                <Box
                  sx={{
                    p: 1.5,
                    borderRadius: "10px",
                    bgcolor: "#F8FAFC",
                    border: "1px solid #E2E8F0",
                    mb: 2,
                  }}
                >
                  <Typography sx={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>
                    Customer:
                  </Typography>
                  <Typography sx={{ fontSize: "0.88rem", fontWeight: 750, color: "#0F172A", mb: 1 }}>
                    {customerName || "Customer Name"}
                  </Typography>

                  <Typography sx={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>
                    Proposed System:
                  </Typography>
                  <Typography sx={{ fontSize: "0.88rem", fontWeight: 750, color: "#005BAC" }}>
                    {systemCapacityKw ? `${systemCapacityKw} kW` : "— kW"} · {systemType}
                  </Typography>
                </Box>

                {/* Calculations Breakdown */}
                <Stack spacing={1.1} sx={{ mb: 2 }}>
                  <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                    <Typography sx={{ fontSize: "0.78rem", color: "#64748B" }}>
                      Items Subtotal
                    </Typography>
                    <Typography sx={{ fontSize: "0.82rem", fontWeight: 700, color: "#0F172A" }}>
                      {currency(itemSubtotal)}
                    </Typography>
                  </Box>

                  {effectiveDiscount > 0 && (
                    <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                      <Typography sx={{ fontSize: "0.78rem", color: "#DC2626" }}>
                        (-) Special Discount
                      </Typography>
                      <Typography sx={{ fontSize: "0.82rem", fontWeight: 700, color: "#DC2626" }}>
                        - {currency(effectiveDiscount)}
                      </Typography>
                    </Box>
                  )}

                  <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                    <Typography sx={{ fontSize: "0.78rem", color: "#64748B" }}>
                      {gstApplicable ? "Taxable Value" : "Price after discount"}
                    </Typography>
                    <Typography sx={{ fontSize: "0.82rem", fontWeight: 700, color: "#0F172A" }}>
                      {currency(subtotalBeforeGst)}
                    </Typography>
                  </Box>

                  {gstApplicable && (<Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <Typography sx={{ fontSize: "0.78rem", color: "#64748B" }}>
                      GST {gstMode === "solar_composite" ? "(70:30 Rule @ 8.9%)" : "(Itemised)"}
                    </Typography>
                    <Typography sx={{ fontSize: "0.82rem", fontWeight: 700, color: "#0F172A" }}>
                      + {currency(gstAmount)}
                    </Typography>
                  </Box>)}

                  <Divider sx={{ my: 0.5 }} />

                  <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                    <Typography sx={{ fontSize: "0.84rem", fontWeight: 800, color: "#0F172A" }}>
                      Gross Project Cost
                    </Typography>
                    <Typography sx={{ fontSize: "0.84rem", fontWeight: 800, color: "#0F172A" }}>
                      {currency(totalAmount)}
                    </Typography>
                  </Box>

                  {Number(subsidyAmount) > 0 && (
                    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <Typography sx={{ fontSize: "0.78rem", fontWeight: 700, color: "#16A34A" }}>
                        Estimated subsidy (information only)
                      </Typography>
                      <Typography sx={{ fontSize: "0.84rem", fontWeight: 750, color: "#16A34A" }}>
                        {currency(subsidyAmount)}
                      </Typography>
                    </Box>
                  )}
                </Stack>

                {/* Quotation total payable Highlight Box */}
                <Box
                  sx={{
                    p: 2,
                    borderRadius: "10px",
                    bgcolor: "#F0FDF4",
                    border: "1.5px solid #86EFAC",
                    textAlign: "center",
                    mb: 2,
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: "0.72rem",
                      fontWeight: 800,
                      color: "#166534",
                      textTransform: "uppercase",
                      letterSpacing: "0.03em",
                      mb: 0.25,
                    }}
                  >
                    Quotation total payable
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: "1.45rem",
                      fontWeight: 900,
                      color: "#15803D",
                      lineHeight: 1.2,
                    }}
                  >
                    {currency(netPayable)}
                  </Typography>
                  <Typography sx={{ fontSize: "0.68rem", color: "#166534", mt: 0.5 }}>
                    Subsidy is information only; it does not reduce this payable amount.
                  </Typography>
                </Box>

                {/* Next Step / Create Quick Action */}
                {activeTab < 2 ? (
                  <Button
                    fullWidth
                    variant="contained"
                    endIcon={<ArrowForwardIcon />}
                    onClick={handleNextTab}
                    sx={{
                      bgcolor: "#005BAC",
                      fontWeight: 750,
                      py: 1.1,
                      borderRadius: "8px",
                      textTransform: "none",
                      "&:hover": { bgcolor: "#00488A" },
                    }}
                  >
                    Next: {activeTab === 0 ? "Pricing & Items" : "Scope & Terms"}
                  </Button>
                ) : (
                  <Button
                    fullWidth
                    variant="contained"
                    disabled={loading}
                    startIcon={!loading && <DescriptionOutlinedIcon />}
                    onClick={handleSubmit}
                    sx={{
                      bgcolor: "#0F172A",
                      fontWeight: 800,
                      py: 1.2,
                      borderRadius: "8px",
                      textTransform: "none",
                      "&:hover": { bgcolor: "#1E293B" },
                    }}
                  >
                    {loading ? "Saving..." : saveDraft ? "Save Draft" : "Confirm and generate"}
                  </Button>
                )}
              </Paper>
            </Box>
          </Box>
        )}
      </DialogContent>

      {/* FOOTER ACTIONS */}
      {!createdQuotation && (
        <DialogActions
          sx={{
            px: { xs: 1.75, sm: 2.5 },
            py: 1.5,
            bgcolor: "#FFFFFF",
            borderTop: "1px solid #E2E8F0",
            flexShrink: 0,
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <Button
            disabled={loading}
            onClick={handleCloseDialog}
            variant="outlined"
            color="inherit"
            sx={{
              color: "#64748B",
              fontWeight: 700,
              textTransform: "none",
              borderRadius: "8px",
            }}
          >
            Cancel
          </Button>

          <Stack direction="row" spacing={1.5}>
            {activeTab > 0 && (
              <Button
                variant="outlined"
                disabled={loading}
                startIcon={<ArrowBackIcon />}
                onClick={() => setActiveTab((p) => p - 1)}
                sx={{
                  borderColor: "#CBD5E1",
                  color: "#334155",
                  fontWeight: 700,
                  textTransform: "none",
                  borderRadius: "8px",
                }}
              >
                Back
              </Button>
            )}

            {activeTab < 2 ? (
              <Button
                variant="contained"
                color="info"
                endIcon={<ArrowForwardIcon />}
                onClick={handleNextTab}
                sx={{
                  bgcolor: "#005BAC",
                  color: "#FFFFFF",
                  fontWeight: 750,
                  px: 2.5,
                  borderRadius: "8px",
                  textTransform: "none",
                  "&:hover": { bgcolor: "#00488A" },
                }}
              >
                Next Step
              </Button>
            ) : (
              <Button
                variant="contained"
                color="inherit"
                disabled={loading}
                startIcon={!loading && <DescriptionOutlinedIcon />}
                onClick={handleSubmit}
                sx={{
                  bgcolor: "#0F172A",
                  color: "#FFFFFF",
                  fontWeight: 800,
                  px: 3,
                  borderRadius: "8px",
                  textTransform: "none",
                  "&:hover": { bgcolor: "#1E293B" },
                }}
              >
                {loading ? "Saving..." : saveDraft ? "Save Draft" : "Confirm and generate"}
              </Button>
            )}
          </Stack>
        </DialogActions>
      )}
    </Dialog>
  );
};

class QuotationErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error('Quotation form could not render:', error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <Dialog open onClose={this.props.onClose} fullWidth maxWidth="sm">
      <DialogTitle>Quotation form could not load</DialogTitle>
      <DialogContent><Alert severity="error">An unexpected error interrupted this form. Your CRM is still available. Close and reopen the form to try again. Unsaved entries may need to be entered again.</Alert></DialogContent>
      <DialogActions><Button variant="outlined" onClick={this.props.onClose}>Close</Button><Button variant="contained" onClick={() => this.setState({ failed: false })}>Retry form</Button></DialogActions>
    </Dialog>;
  }
}

const CreateQuotationModal = (props) =>
  props.open ? <QuotationErrorBoundary onClose={props.onClose}><QuotationDialog {...props} /></QuotationErrorBoundary> : null;

export default CreateQuotationModal;
