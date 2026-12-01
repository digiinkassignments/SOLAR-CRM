import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Box, Paper, Typography, Button, Stack, CircularProgress } from "@mui/material";
import PrintIcon from "@mui/icons-material/Print";
import DownloadIcon from "@mui/icons-material/Download";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import toast from "react-hot-toast";
import api from "../../api/axios";
import SolarInvoiceDocument from "./SolarInvoiceDocument";
import { getInvoiceTitle, getInvoiceTotals, invoiceMoney, resolveInvoiceLogo } from "./invoiceDocumentHelpers";

export default function DynamicInvoiceView() {
  const { token } = useParams();
  const [searchParams] = useSearchParams();
  const creditToken = searchParams.get("credit");
  const documentKey = `${token}:${creditToken || "invoice"}`;
  const [loaded, setLoaded] = useState({ token: null, invoice: null, error: null });
  const [failedLogo, setFailedLogo] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const emailBusy = useRef(false);
  const pdfBusy = useRef(false);
  const autoDownloadedToken = useRef(null);
  const invoice = loaded.token === documentKey ? loaded.invoice : null;
  const loading = loaded.token !== documentKey;
  const wantsDownload = searchParams.get("download") === "true";
  const resolvedLogo = resolveInvoiceLogo(invoice?.company);
  const logoSrc = resolvedLogo !== failedLogo ? resolvedLogo : null;

  useEffect(() => {
    const controller = new AbortController();
    api.get(`/invoices/public/${token}${creditToken ? `/credit-notes/${creditToken}` : ""}`, { signal: controller.signal }).then((response) => {
      if (controller.signal.aborted) return;
      if (!response.data?.success || !response.data?.data) {
        setLoaded({ token: documentKey, invoice: null, error: "Invoice not found or link unavailable." });
        return;
      }
      setLoaded({ token: documentKey, invoice: response.data.data, error: null });
    }).catch((error) => {
      if (!controller.signal.aborted) setLoaded({ token: documentKey, invoice: null, error: error.response?.data?.message || "This invoice could not be loaded. Please try again." });
    });
    return () => controller.abort();
  }, [token, creditToken]);

  const downloadPdf = useCallback(async () => {
    const element = document.getElementById("printable-tax-invoice");
    if (!invoice || !element || pdfBusy.current) return;
    pdfBusy.current = true;
    setDownloading(true);
    toast.loading("Preparing invoice PDF…", { id: "invoice-pdf" });
    try {
      await document.fonts?.ready;
      await Promise.all(Array.from(element.querySelectorAll("img")).map((image) => typeof image.decode === "function" ? image.decode().catch(() => undefined) : Promise.resolve()));
      const module = await import("html2pdf.js");
      const html2pdf = module.default || module;
      const reference = String(invoice.invoice_number || "Invoice");
      const worker = html2pdf().set({
        margin: [12, 10, 15, 10], filename: `${getInvoiceTitle(invoice).replaceAll(" ", "_")}_${reference.replace(/[^a-z0-9_.-]/gi, "_")}.pdf`,
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, logging: false, scrollY: 0, scrollX: 0, windowWidth: Math.max(element.scrollWidth, 794) },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        // Capture continuous content; page-break padding can push only the footer onto page two.
        pagebreak: { mode: [] },
      }).from(element).toPdf();
      const pdf = await worker.get("pdf");
      const canvas = await worker.get("canvas");
      const naturalHeight = canvas.height * 190 / canvas.width;
      const height = Math.min(naturalHeight, 277);
      const width = height * canvas.width / canvas.height;
      while (pdf.internal.getNumberOfPages() > 0) pdf.deletePage(1);
      pdf.addPage("a4", "portrait");
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.98), "JPEG", (210 - width) / 2, 8, width, height);
      pdf.setFontSize(8);
      pdf.setTextColor(90, 90, 90);
      pdf.text(`${reference} - 1 / 1`, 200, 291, { align: "right" });
      if (pdf.internal.getNumberOfPages() !== 1) throw new Error("Invoice must have exactly one page.");
      pdf.save(`${getInvoiceTitle(invoice).replaceAll(" ", "_")}_${reference.replace(/[^a-z0-9_.-]/gi, "_")}.pdf`);
      toast.success("Invoice PDF downloaded.", { id: "invoice-pdf" });
    } catch (error) {
      console.error("Invoice PDF export failed:", error);
      toast.error("PDF could not be generated. Use Print to save a copy.", { id: "invoice-pdf" });
    } finally {
      pdfBusy.current = false;
      setDownloading(false);
    }
  }, [invoice]);

  useEffect(() => {
    if (!invoice || !wantsDownload || autoDownloadedToken.current === documentKey) return;
    const timer = setTimeout(() => {
      autoDownloadedToken.current = documentKey;
      downloadPdf();
    }, 300);
    return () => clearTimeout(timer);
  }, [invoice, wantsDownload, token, downloadPdf]);

  if (loading) return <Stack alignItems="center" justifyContent="center" spacing={2} sx={{ minHeight: "80vh", bgcolor: "#F8F8F8" }}><CircularProgress size={34} sx={{ color: "#333333" }} /><Typography sx={{ color: "#666666", fontSize: "0.85rem" }}>Loading invoice…</Typography></Stack>;
  if (!invoice || loaded.error) return <Box sx={{ p: 3, pt: 8 }}><Paper elevation={0} sx={{ maxWidth: 480, mx: "auto", p: 3, border: "1px solid #DDDDDD", textAlign: "center" }}><Typography sx={{ fontSize: "1.1rem", fontWeight: 800, color: "#111111", mb: 1 }}>Invoice unavailable</Typography><Typography sx={{ color: "#666666", fontSize: "0.85rem", lineHeight: 1.7 }}>{loaded.error || "Contact the invoice issuer for an updated invoice link."}</Typography><Button onClick={() => window.location.reload()} sx={{ color: "#111111", textTransform: "none", mt: 2 }}>Try again</Button></Paper></Box>;

  const sendEmail = async () => {
    if (invoice.document_type === "Credit Note") { toast.error("Share this credit note using its link."); return; }
    if (emailBusy.current) return;
    if (!localStorage.getItem("token")) { toast.error("Sign in to the CRM to send an invoice email."); return; }
    if (!invoice.customer_email) { toast.error("Save the customer's email address first."); return; }
    emailBusy.current = true;
    toast.loading("Sending invoice?", { id: "invoice-email" });
    try {
      const response = await api.post(`/invoices/${invoice.id}/send-email`);
      toast.success(response.data.message, { id: "invoice-email" });
    } catch (error) { toast.error(error.response?.data?.message || "Could not send invoice email.", { id: "invoice-email" }); }
    finally { emailBusy.current = false; }
  };
  const totals = getInvoiceTotals(invoice);
  const shareWhatsApp = () => {
    const digits = String(invoice.customer_phone || "").replace(/\D/g, "");
    const phone = digits.length === 10 ? `91${digits}` : digits;
    const publicUrl = window.location.href;
    const text = `${getInvoiceTitle(invoice)}: ${invoice.invoice_number}\nCustomer: ${invoice.customer_name}\nNet payable: ${invoiceMoney(totals.net)}\nAmount received: ${invoiceMoney(totals.paid)}\nBalance due: ${invoiceMoney(totals.balance)}\nPayment status: ${totals.status}\n\nView invoice and download PDF:\n${publicUrl}`;
    window.open(`https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <Box className="invoice-public-page" sx={{ bgcolor: "#F3F3F3", minHeight: "100vh", px: { xs: 1, sm: 2 }, py: { xs: 1.5, sm: 3 } }}>
      <Box className="no-print" sx={{ maxWidth: 794, mx: "auto", mb: 2, p: 2, bgcolor: "#FFFFFF", border: "1px solid #DDDDDD", borderRadius: "9px", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 1.5 }}>
        <Box sx={{ minWidth: 0 }}><Typography sx={{ color: "#111111", fontWeight: 800, fontSize: "0.9rem", overflowWrap: "anywhere" }}>{getInvoiceTitle(invoice)} {invoice.invoice_number}</Typography><Typography sx={{ color: "#666666", fontSize: "0.74rem", mt: 0.35 }}>{totals.status} · Balance due {invoiceMoney(totals.balance)}</Typography></Box>
        <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1} sx={{ "& .MuiButton-root": { minHeight: 37, borderRadius: "7px", fontSize: "0.74rem", fontWeight: 700, textTransform: "none" } }}>
          <Button variant="outlined" startIcon={<WhatsAppIcon fontSize="small" />} disabled={!invoice.customer_phone} onClick={shareWhatsApp} sx={{ color: "#333333", borderColor: "#CCCCCC" }}>Share</Button>
          <Button variant="outlined" disabled={invoice.document_type === "Credit Note"} onClick={sendEmail} sx={{ color: "#333333", borderColor: "#CCCCCC" }}>Send email</Button>
          <Button variant="outlined" startIcon={<PrintIcon fontSize="small" />} onClick={() => window.print()} sx={{ color: "#333333", borderColor: "#CCCCCC" }}>Print</Button>
          <Button variant="contained" startIcon={<DownloadIcon fontSize="small" />} disabled={downloading} onClick={downloadPdf} sx={{ color: "#FFFFFF", bgcolor: "#111111", boxShadow: "none", "&:hover": { bgcolor: "#333333", boxShadow: "none" } }}>{downloading ? "Preparing PDF…" : "Download PDF"}</Button>
        </Stack>
      </Box>
      <SolarInvoiceDocument invoice={invoice} logoSrc={logoSrc} onLogoError={() => setFailedLogo(resolvedLogo)} />
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 12mm 10mm 15mm; }
          html, body { margin: 0 !important; padding: 0 !important; background: #FFFFFF !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .no-print { display: none !important; }
          .invoice-public-page { padding: 0 !important; background: #FFFFFF !important; }
          .invoice-a4-page { box-shadow: none !important; border: none !important; margin: 0 !important; padding: 0 !important; width: 100% !important; height: auto !important; max-height: none !important; overflow: visible !important; }
          .invoice-a4-page thead { display: table-header-group; }
          .invoice-a4-page tr, .invoice-a4-page .pdf-keep-together { break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>
    </Box>
  );
}
