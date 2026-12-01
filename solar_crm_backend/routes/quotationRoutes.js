const governance = require("../services/quotationGovernance");
const express = require("express");
const router = express.Router();

const { verifyToken } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const {
  createQuotation,
  getQuotations,
  getQuotationById,
  getPublicQuotation,
  acceptPublicQuotation,
  updateQuotation,
  deleteQuotation,
  bulkDeleteQuotations,
  duplicateQuotation,
  updateQuotationStatus,
  sendQuotationEmail,
} = require("../controllers/quotationController");

async function leadQuotationGuard(req,res,next) {
  if (!req.body.lead_id) return next();
  try { await require('../services/leadStatusActions').guardQuote(req.db,req.body.lead_id,req.user); next(); }
  catch (error) { res.status(error.status || 500).json({success:false,message:error.status?error.message:'Could not validate lead quotation.'}); }
}
router.use(async (req,res,next) => {
  if (req.method==='GET') return next();
  try { await require('../services/quotationEquipment').ensure(req.db); await require('../services/quotationEquipmentSettings').ensure(req.db); await require('../services/quotationGstPolicy').ensure(req.db); await require('../services/leadActivityEvents').prepare(req.db || require('../config/db').db); next(); }
  catch { res.status(503).json({success:false,message:'Quotation activity storage unavailable.'}); }
});
const ROLE_SUPER_ADMIN = 1;
const ROLE_MANAGER = 2;
const ROLE_SALES = 3;

// ── PUBLIC ROUTES (No Auth Required for Customer Proposal Web View) ──
router.get("/public/:token", getPublicQuotation);
router.post("/public/:token/accept", governance.assertApproved, acceptPublicQuotation);

// ── AUTHENTICATED CRM ROUTES ──
router.get("/", verifyToken, getQuotations);
router.get('/equipment-settings', verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER, ROLE_SALES), async (req, res, next) => {
  try {
    const settings = require('../services/quotationEquipmentSettings');
    await settings.ensure(req.db);
    res.json({ success: true, data: await settings.read(req.db) });
  } catch (error) { next(error); }
});
router.put('/equipment-settings', verifyToken, authorizeRoles(ROLE_SUPER_ADMIN), async (req, res, next) => {
  try { res.json({ success: true, data: await require('../services/quotationEquipmentSettings').update(req.db, req.body, req.user.id) }); }
  catch (error) { if (error.status) return res.status(error.status).json({ success: false, message: error.message }); next(error); }
});
router.post('/gst-preview', verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER, ROLE_SALES), require('../services/quotationGstPolicy').preview);
router.post("/", verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER, ROLE_SALES), leadQuotationGuard, governance.writeGuard, createQuotation);
router.get('/:id/gst-audit', verifyToken, authorizeRoles(ROLE_SUPER_ADMIN), async (req,res,next) => {
  try {
    if (Number(req.user.role_id) !== ROLE_SUPER_ADMIN) return res.status(403).json({success:false,message:'Only Super Admin can view GST exception audit.'});
    await require('../services/quotationGstPolicy').ensure(req.db);
    const [rows] = await req.db.query('SELECT a.*,u.full_name AS actor_name FROM crm_document_gst_policy_audit a LEFT JOIN users u ON u.id=a.actor_id WHERE a.quotation_id=? ORDER BY a.id DESC LIMIT 100',[req.params.id]);
    res.json({success:true,data:rows});
  } catch(error) { next(error); }
});
router.get("/:id", verifyToken, getQuotationById);
router.put("/:id", verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER, ROLE_SALES), governance.writeGuard, updateQuotation);
router.post("/:id/duplicate", verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER, ROLE_SALES), (req,res,next)=>{req.governanceDuplicate=true;next();}, governance.writeGuard, duplicateQuotation);
router.post("/:id/send-email", verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER, ROLE_SALES), governance.assertApproved, sendQuotationEmail);
router.patch("/:id/status", verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER, ROLE_SALES), governance.assertApproved, updateQuotationStatus);

// Only Super Admin can delete quotations
router.post("/bulk-delete", verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER), bulkDeleteQuotations);
router.delete("/:id", verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER), deleteQuotation);

module.exports = router;
