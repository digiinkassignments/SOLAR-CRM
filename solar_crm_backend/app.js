const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
// Only explicitly trusted reverse proxies may supply the client IP.
if (process.env.TRUST_PROXY_CIDRS) app.set('trust proxy', process.env.TRUST_PROXY_CIDRS.split(',').map(value => value.trim()).filter(Boolean));

// ── Middlewares ──────────────────────────────────────────────
app.use(cors());
app.use('/api/announcements', express.json({limit:'2mb',verify:(req,res,buffer)=>{req.announcementRawBody=Buffer.from(buffer);}}));
app.use('/api/leads/events/send-wish', express.json({limit:'5mb'}));
app.use(
  express.json({
    verify: (req, res, buffer) => {
      if (req.originalUrl.startsWith('/api/integrations/webhooks/'))
        req.integrationRawBody = Buffer.from(buffer);
    },
  })
);
app.use(express.urlencoded({ extended: true }));

// Public registration must run before tenant resolution (apex website has no tenant DB).
app.use('/api/public/trial', require('./routes/publicTrialRoutes'));

// ── Static Uploads ───────────────────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/api/uploads', express.static(path.join(__dirname, 'uploads')));

// ── Dynamic Client DB Middleware ─────────────────────────────
const { clientDbMiddleware } = require('./config/clientDb');
app.use(clientDbMiddleware);
app.use(require('./middleware/publicTrialAccess'));

// ── Fallback — req.db na ho to default db use karo ──────────
const { db: defaultDb } = require('./config/db');
app.use((req, res, next) => {
  if (!req.db) req.db = defaultDb;
  next();
});

// ── Route Imports (existing) ─────────────────────────────────
app.use(require('./services/auditDatabase').contextMiddleware);
app.use(require('./services/auditLedger').middleware);
app.use('/api/enquiry', require('./routes/publicEnquiryRoutes'));
app.post('/api/auth/refresh/logout', require('./services/sessionSecurity').originGuard, async(req,res,next)=>{try{const service=require('./services/sessionSecurity');await service.ensure(req.db);const raw=service.cookie(req,'crm_refresh');if(raw)await req.db.query("UPDATE login_sessions SET ended_ms=?,end_reason='logout',ended_by=user_id WHERE refresh_hash=? AND ended_ms IS NULL AND tenant_key=?",[Date.now(),service.hash(raw),String(req.clientInfo?.id||'local')]);service.setCookie(req,res,'crm_refresh','',0,'/api/auth/refresh');res.json({success:true});}catch(e){next(e);}});
app.post('/api/auth/refresh', require('./services/sessionSecurity').originGuard, (req,res,next)=>require('./services/sessionSecurity').refresh(req,res).catch(next));
app.use('/api/announcements/public', require('./routes/announcementPublicRoutes'));
app.use(require('./middleware/sessionGuard'));
// Tenant-level AI owns its entry guard; each business tool re-enters the existing
// authenticated API including portal, manager, engineer and record-level guards.
app.use('/api/solops-ai', require('./routes/solopsAiRoutes'));
app.use(async(req,res,next)=>{try{if(req.captureAuditBefore)await req.captureAuditBefore();next();}catch(e){next(e);}});
app.use('/api/audit', require('./routes/auditRoutes'));
app.use('/api/auth/sessions', require('./routes/sessionRoutes'));
app.use('/api/calendar', require('./routes/calendarRoutes'));
app.use(require('./middleware/portalContext'));
app.use('/api/portals', require('./routes/portalRoutes'));
app.use(require('./middleware/managerContext'));
app.use(require('./middleware/engineerContext'));

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const profileRoutes = require('./routes/profileRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const leadRoutes = require('./routes/leadRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

// ── NEW: Route Imports ───────────────────────────────────────
const superAdminRoutes = require('./routes/superAdminRoutes');
const subscriptionRoutes = require('./routes/subscriptionRoutes');
const calculatorRoutes = require('./routes/calculatorRoutes');
const quotationRoutes = require('./routes/quotationRoutes');
const surveyRoutes = require('./routes/surveyRoutes');
const dealRoutes = require('./routes/dealRoutes');
const subsidyRoutes = require('./routes/subsidyRoutes');
const stockRoutes = require('./routes/stockRoutes');
const invoiceRoutes = require('./routes/invoiceRoutes');
const projectRoutes = require('./routes/projectRoutes');
const procurementRoutes = require('./routes/procurementRoutes');
const inspectionRoutes = require('./routes/inspectionRoutes');
const installationLogRoutes = require('./routes/installationLogRoutes');
const commissioningRoutes = require('./routes/commissioningRoutes');
const finalInspectionRoutes = require('./routes/finalInspectionRoutes');
const handoverRoutes = require('./routes/handoverRoutes');
const warrantyRoutes = require('./routes/warrantyRoutes');

// ── Existing API Routes ──────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/announcements', require('./routes/announcementRoutes'));
app.use('/api/integrations', require('./routes/integrationRoutes'));
// Historical simulations remain owner-private via /solops-ai/legacy-history.
// Retired mutation/provider routes must not bypass the new access/usage policy.
app.use('/api/solar-chatbot', (_req,res)=>res.status(410).json({success:false,message:'Open SolOps AI from the navbar. Previous simulations remain in your private Archive.'}));
// Assistant is disabled globally; do not load provider routes or make AI calls.
app.use('/api/assistant', (_req, res) => res.status(410).json({ message: 'CRM AI assistant is disabled.' }));
app.use('/api/leads', leadRoutes);
app.use('/api/duplicates', require('./routes/duplicateRoutes'));
app.use('/api/amc-plans', require('./routes/amcPlanRoutes'));
app.use('/api/field-work', require('./routes/fieldWorkRoutes'));
app.use('/api/sales-workflow', require('./routes/salesWorkflowRoutes'));
app.use('/api/quotation-governance', require('./routes/quotationGovernanceRoutes'));
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/custom-fields', require('./routes/customFieldRoutes'));
app.use('/api/lead-config', require('./routes/leadConfigRoutes'));
app.use('/api/roles', require('./routes/roleRoutes'));
app.use('/api/notifications', notificationRoutes);

// ── NEW: API Routes ──────────────────────────────────────────
app.use('/api/superadmin', superAdminRoutes);
app.use('/api/subscription', subscriptionRoutes);
app.use('/api/calculator', calculatorRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/surveys', surveyRoutes);
app.use('/api/deals', dealRoutes);
app.use('/api/subsidy', subsidyRoutes);
const loanRoutes = require('./routes/loanRoutes');
app.use('/api/loans', loanRoutes);
app.use('/api/stock', stockRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/projects/:id/inspection', inspectionRoutes);
app.use('/api/projects/:id/installation-logs', installationLogRoutes);
app.use('/api/projects/:id/commissioning', commissioningRoutes);
app.use('/api/projects/:id/final-inspection', finalInspectionRoutes);
app.use('/api/projects/:id/handover', handoverRoutes);
app.use('/api/projects/:id/warranty', warrantyRoutes);
const reportRoutes = require('./routes/reportRoutes');
app.use('/api/reports', reportRoutes);
app.use('/api/procurement', procurementRoutes);
const customerRoutes = require('./routes/customerRoutes');
app.use('/api/customers', customerRoutes);
const aiRoutes = require('./routes/aiRoutes');
app.use('/api/ai', aiRoutes);
const reviewRoutes = require('./routes/reviewRoutes');
app.use('/api/public/review', reviewRoutes);

// ── Base Route ───────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({ success: true, message: 'Solar CRM API Running' });
});

// ── Global Error Handler (File size limits & Multer) ───────────
app.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      success: false,
      message: 'File size too large! Maximum allowed upload size is 5MB.',
    });
  }
  if (err.name === 'MulterError') {
    return res.status(400).json({
      success: false,
      message: `File upload error: ${err.message}`,
    });
  }
  if (err.message && err.message.includes('Only JPG, JPEG, PNG and WEBP')) {
    return res.status(400).json({
      success: false,
      message: err.message,
    });
  }
  console.error('Server error:', err);
  res.status(500).json({
    success: false,
    message: err.message || 'Internal server error.',
  });
});

module.exports = app;
