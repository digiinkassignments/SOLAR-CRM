const express = require("express");
const router = express.Router();

const { verifyToken } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const {
  sendInvoiceEmail,
  createInvoice,
  getInvoices,
  getInvoiceById,
  getPublicInvoice,
  recordPayment,
  deleteInvoice,
  bulkDeleteInvoices,
} = require("../controllers/invoiceController");

const billing = require("../controllers/invoiceBillingController");
const ROLE_SUPER_ADMIN = 1;
const ROLE_MANAGER = 2;
const ROLE_SALES = 3;

// ── PUBLIC ROUTE (Customer Web View / PDF download) ──
router.get("/public/:token/credit-notes/:creditToken", billing.publicCredit);
router.get("/public/:token", getPublicInvoice);

// ── AUTHENTICATED CRM ROUTES ──
// All authenticated users can view their invoices
router.post("/gst-preview", verifyToken, authorizeRoles(1,2), billing.preview);
router.patch("/:id", verifyToken, authorizeRoles(1,2), billing.update);
router.post("/:id/issue", verifyToken, authorizeRoles(1,2), billing.issue);
router.post("/:id/credit-notes", verifyToken, authorizeRoles(1,2), billing.credit);
router.get("/:id/billing", verifyToken, billing.history);
router.get("/", verifyToken, getInvoices);
router.get("/:id", verifyToken, getInvoiceById);

// Only Super Admin & Manager can create invoices and record payments (Sales is Read-Only)
router.post("/", verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER), billing.create);
router.post("/:id/send-email", verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER, ROLE_SALES), sendInvoiceEmail);
router.post("/:id/payments", verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER), recordPayment);

// Only Super Admin can delete invoices
router.post("/bulk-delete", verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER), billing.bulkRemove);
router.delete("/:id", verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER), billing.remove);

module.exports = router;
