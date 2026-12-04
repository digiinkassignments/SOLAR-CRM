const express = require('express');
const router = express.Router();

const { verifyToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

const {
  createLead,
  getLeads,
  getLeadById,
  getTeamFollowupsList,
  updateLead,
  updateLeadStatus,
  assignLead,
  bulkReassign,
  bulkImport,
  addFollowup,
  getFollowups,
  getActivityLogs,
  deleteLead,
  bulkDeleteLeads,
  getDateWiseFollowups,
  getBirthdayEvents,
  sendClientWish,
} = require('../controllers/leadController');

const { generateQuotationPDF, generateInvoicePDF } = require('../controllers/pdfController');

const ROLE_SUPER_ADMIN = 1;
const ROLE_MANAGER = 2;
const ROLE_SALES = 3;

// Commercial lead records and notes belong to sales roles. Engineers use the
// assigned survey workspace, which exposes only the field information they need.
// The read-only report handler checks the assigned engineer before returning fields.
router.get('/:id/logs/:entryId/related', verifyToken, require('../controllers/leadRelatedActivityController'));
router.use(verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER, ROLE_SALES));

const requireLeadAccess = async (req, res, next) => {
  try {
    const allowed = await require('../models/leadModel').isLeadAccessibleByUser(
      req.params.id, req.user.role_id, req.user.id, req.db
    );
    if (!allowed) return res.status(403).json({ success: false, message: 'You do not have access to this lead.' });
    const [rows] = await req.db.query('SELECT id FROM leads WHERE id=? AND is_deleted=0', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Lead not found.' });
    next();
  } catch (error) {
    next(error);
  }
};

const lifecycle = require('../services/leadLifecycle');
const undoDelete=require('../services/leadDeleteUndo');
router.get('/pending-deletes',verifyToken,undoDelete.handler(undoDelete.pending));
router.post('/delete-undo/:actionId',verifyToken,undoDelete.handler(undoDelete.undo));
router.post('/:id/delete-request',verifyToken,undoDelete.handler(undoDelete.request));
router.get('/archived', verifyToken, lifecycle.list);
router.get('/lifecycle-audit', verifyToken, lifecycle.action('audit'));
router.post('/bulk-actions', verifyToken, lifecycle.bulk);
router.get('/:id/delete-check', verifyToken, lifecycle.action('deleteCheck'));
router.get('/:id/delete-preview', verifyToken, lifecycle.action('preview'));
router.post('/:id/restore', verifyToken, lifecycle.action('restore'));
router.delete('/:id/permanent', verifyToken, lifecycle.action('purge'));
router.post('/:id/whatsapp-opened', verifyToken, require('../services/leadActivityEvents').whatsappOpened);
router.get('/', verifyToken, getLeads);
router.post(
  '/',
  verifyToken,
  authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER, ROLE_SALES),
  createLead
);

// ⚠️ /:id se UPAR rakhna zaroori hai
router.patch(
  '/bulk-reassign',
  verifyToken,
  authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER),
  bulkReassign
);
router.post('/bulk-import/preview', verifyToken, authorizeRoles(1, 2), async (req, res) => {
  try {
    res.json({
      success: true,
      ...(await require('../services/duplicateImport').preview(req.db, req.body.leads, req.user)),
    });
  } catch (error) {
    res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Could not validate import.',
      });
  }
});
router.post(
  '/bulk-import',
  verifyToken,
  authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER),
  bulkImport
);
router.post(
  '/bulk-delete',
  verifyToken,
  authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER),
  (req,res) => { req.body = {...req.body,action:'delete'}; return lifecycle.bulk(req,res); }
);
router.get('/team/followups', verifyToken, authorizeRoles(ROLE_MANAGER), getTeamFollowupsList);

// Date-wise Follow-ups (Today, Overdue, Upcoming, Custom Date Filter)
router.get('/followups/calendar', verifyToken, getDateWiseFollowups);

// Birthday & Anniversary Events / Wish Dispatcher
router.get('/events/birthdays', verifyToken, getBirthdayEvents);
router.post('/events/send-wish', verifyToken, sendClientWish);

// PDF Generation Routes
router.get('/:id/quotation-pdf', verifyToken, requireLeadAccess, generateQuotationPDF);
router.get('/:id/invoice-pdf', verifyToken, requireLeadAccess, generateInvoicePDF);

router.get('/reference/:reference', verifyToken, (req,res,next) => { const id=require('../services/leadReference').decode(req.params.reference,req); if(!id)return res.status(404).json({success:false,message:'Lead not found.'});req.params.id=id;return getLeadById(req,res,next); });
router.get('/:id', verifyToken, getLeadById);
router.put('/:id', verifyToken, updateLead);
router.patch('/:id/status', verifyToken, require('../services/leadStatusActions').handler('status'));
router.post('/:id/cancel-survey', verifyToken, require('../services/leadStatusActions').handler('cancel'));
router.post('/:id/assign', verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER), require('../services/leadStatusActions').handler('assign'));
router.post('/:id/followups', verifyToken, addFollowup);
router.get('/:id/followups', verifyToken, getFollowups);
router.get('/:id/logs', verifyToken, getActivityLogs);
router.get('/:id/logs/:entryId/related', verifyToken, require('../controllers/leadRelatedActivityController'));
router.patch('/:id/logs/:entryId', verifyToken, require('../controllers/leadController').editActivityRemark);
router.delete('/:id', verifyToken, authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER), lifecycle.action('delete'));

module.exports = router;
