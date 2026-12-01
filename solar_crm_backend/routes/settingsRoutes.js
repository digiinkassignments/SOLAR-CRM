const express = require("express");

const router = express.Router();

const { verifyToken } = require("../middleware/authMiddleware");

const {
    uploadCompanyLogo,
    processCompanyLogo
} = require("../middleware/uploadMiddleware");

const {

    getSettings,
    updateSettings,
    updateCompanyLogo

} = require("../controllers/settingsController");

// ======================================
// Get Settings
// ======================================

router.get(

    "/",

    verifyToken,

    getSettings

);

// ======================================
// Update Settings
// ======================================

router.put(

    "/",

    verifyToken,

    updateSettings

);

// ======================================
// Update Company Logo
// ======================================

router.put(
    "/logo",
    verifyToken,
    uploadCompanyLogo.single("company_logo"),
    processCompanyLogo,
    updateCompanyLogo
);

// Tenant-specific lead alert thresholds; only Super Admin can change them.
router.get('/lead-alerts', verifyToken, async (req,res,next) => {
    try {
        if (![1,2,3].includes(Number(req.user.role_id))) return res.status(403).json({message:'Access denied.'});
        res.json({success:true,data:await require('../services/leadAlerts').preferences(req.db)});
    } catch (error) { next(error); }
});
router.put('/lead-alerts', verifyToken, async (req,res,next) => {
    try {
        if (Number(req.user.role_id)!==1) return res.status(403).json({message:'Only Super Admin can change lead alerts.'});
        const service = require('../services/leadAlerts');
        const keys = Object.keys(service.DEFAULTS);
        const values = keys.map(key=>req.body[key]);
        if (values.some(v=>!Number.isInteger(v)||v<1||v>365)) return res.status(400).json({message:'Each threshold must be a whole number from 1 to 365.'});
        await service.preferences(req.db);
        await req.db.query(`UPDATE crm_lead_alert_settings SET ${keys.map(key=>key+'=?').join(',')} WHERE id=1`,values);
        res.json({success:true,data:await service.preferences(req.db)});
    } catch (error) { next(error); }
});
const gstRules = require('../services/customerTypeGstRules');
router.get('/gst-rules', verifyToken, gstRules.handler('list'));
router.get('/gst-rules/audit', verifyToken, gstRules.handler('audit'));
router.put('/gst-rules/:type', verifyToken, gstRules.handler('update'));

const invoiceBilling = require("../controllers/invoiceBillingController");
router.get("/invoice-billing", verifyToken, invoiceBilling.settings);
router.put("/invoice-billing", verifyToken, invoiceBilling.settings);

module.exports = router;
