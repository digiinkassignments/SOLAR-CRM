const express = require('express');
const router = express.Router();

const { verifyToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { clientDbMiddleware } = require('../config/clientDb');

const {
  getCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  convertCustomerToProject,
  bulkConvertCustomersToProjects,
} = require('../controllers/customerController');

const ROLE_SUPER_ADMIN = 1;
const ROLE_MANAGER = 2;
const ROLE_SALES = 3;

// ── PROTECTED CRM ROUTES ──
router.use(verifyToken);
if (typeof clientDbMiddleware === 'function') {
  router.use(clientDbMiddleware);
}

router.use((req, res, next) => {
  if (
    req.clientInfo?.id &&
    req.user?.client_id &&
    Number(req.clientInfo.id) !== Number(req.user.client_id)
  )
    return res.status(403).json({ success: false, message: 'Sign in to this company again.' });
  next();
});
const recycle = require('../controllers/customerDeletionController');
router.get('/recycle-bin', authorizeRoles(1), recycle.list);
router.post('/:id/restore', authorizeRoles(1), recycle.restore);
router.get('/:id/delete-preview', recycle.preview);
router.delete('/recycle-bin/:id',recycle.permanent);
router.get('/:id/export', recycle.export);
router.use(require('./customerWorkspaceRoutes'));

// 1. View Customers List & 360 Profile (Admin, Manager & Sales)
router.get('/',(req,res,next)=>req.user.portal_role==='application-manager'?next():authorizeRoles(1,2,3)(req,res,next),getCustomers);
router.get('/:id',(req,res,next)=>req.user.portal_role==='application-manager'?next():authorizeRoles(1,2,3)(req,res,next),getCustomerById);

// 2. Create / Update Customer (Admin & Manager)
router.post('/', authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER), createCustomer);
router.put('/:id', authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER), updateCustomer);
router.post('/:id/convert-to-project', authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER), convertCustomerToProject);
router.post('/bulk-convert-to-project', authorizeRoles(ROLE_SUPER_ADMIN, ROLE_MANAGER), bulkConvertCustomersToProjects);

// 3. Delete Customer (Super Admin only)
router.delete('/:id', recycle.archive);

module.exports = router;
