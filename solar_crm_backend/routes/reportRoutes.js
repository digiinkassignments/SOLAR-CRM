const managerScope=require("../utils/managerScope");
const path = require('path');
const os = require('os');
const fsSync = require('fs');
const { spawn } = require('child_process');
const express = require("express");
const router = express.Router();
const { verifyToken } = require("../middleware/authMiddleware");
const { db: defaultDb } = require("../config/db");
const reportExportJobs = require('../services/reportExportJobs');
const reportExportAudit = require('../services/reportExportAudit');
reportExportJobs.startWorker(defaultDb);

router.use(verifyToken, async (req, res, next) => {
  if (req.portalRole === 'finance' && /^\/billing-tax(?:\/export)?$/.test(req.path)) return next();
  if ([1, 2].includes(Number(req.user?.role_id))) return next();
  let permissions = req.user?.permissions;
  if (!Array.isArray(permissions)) {
    try {
      const [rows] = await (req.db || defaultDb).query('SELECT r.permissions FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id=? LIMIT 1', [req.user.id]);
      permissions = typeof rows[0]?.permissions === 'string' ? JSON.parse(rows[0].permissions) : rows[0]?.permissions;
    } catch (_) { permissions = []; }
  }
  if (Array.isArray(permissions) && permissions.includes('reports:view')) return next();
  return res.status(403).json({ success:false, message:'You do not have permission to view reports.' });
});

router.use('/explorer', require('./reportExplorerRoutes'));

router.get('/billing-tax', async (req, res) => {
  try { const data=await require('../services/billingTaxReports').report(req.db || defaultDb,req.user,req.query);
    if(req.query.download==='1') await reportExportAudit.record(req.db || defaultDb,{jobId:require('crypto').randomUUID(),userId:req.user.id,action:'download',exportType:'billing-tax-'+data.view,status:'completed'});
    res.json({success:true,data}); }
  catch(error) { res.status(error.status || 500).json({success:false,message:error.status ? error.message : 'Billing tax report unavailable. Please retry.'}); }
});
router.get('/billing-tax/export', async (req,res) => {
  try {
    await require('../services/billingTaxReports').csv(req.db || defaultDb,req.user,req.query,res);
    await reportExportAudit.record(req.db || defaultDb,{jobId:require('crypto').randomUUID(),userId:req.user.id,action:'download',exportType:'billing-tax-'+(req.query.view || 'revenue'),status:'completed'});
  } catch(error) { if(res.headersSent) return res.destroy(error); res.status(error.status || 500).json({success:false,message:error.status ? error.message : 'Billing export unavailable.'}); }
});
router.post('/exports', verifyToken, (req, res) => {
  const job = reportExportJobs.create(req.db || defaultDb, req.user, req.body?.type || 'executive');
  reportExportAudit.record(req.db || defaultDb, { jobId: job.id, userId: req.user?.id, action: 'create', exportType: job.type, status: job.status });
  res.status(202).json({ success: true, data: { id: job.id, status: job.status, progress: job.progress } });
});
router.get('/exports', verifyToken, async (req, res) => {
  res.json({ success: true, data: await reportExportJobs.list(req.db || defaultDb, req.user) });
});
router.get('/exports/audit', verifyToken, async (req, res) => {
  try { res.json({ success: true, data: await reportExportAudit.list(req.db || defaultDb, req.user?.id) }); }
  catch (error) { res.status(500).json({ success: false, message: 'Export audit history unavailable.' }); }
});
router.post('/exports/xlsx', verifyToken, async (req, res) => {
  const output = path.join(os.tmpdir(), `solar-report-${Date.now()}-${req.user.id}.xlsx`);
  const child = spawn(process.env.PYTHON_BIN || 'python', [path.join(__dirname, '..', 'scripts', 'generate_report_xlsx.py')]);
  let error = ''; child.stderr.on('data', (chunk) => { error += chunk.toString(); });
  child.on('error', (e) => { try { fsSync.unlinkSync(output); } catch (_) {} res.status(500).json({ success: false, message: e.message }); });
  child.on('close', (code) => { if (code !== 0) return res.status(500).json({ success: false, message: error || 'Could not generate Excel report.' }); res.download(output, req.body?.filename || 'solar-crm-report.xlsx', () => { try { fsSync.unlinkSync(output); } catch (_) {} }); });
  child.stdin.end(JSON.stringify({ sheets: req.body?.sheets || {}, output }));
});
router.get('/exports/:id', verifyToken, (req, res) => {
  const job = reportExportJobs.get(req.params.id, req.user);
  if (!job) return res.status(404).json({ success: false, message: 'Export job not found.' });
  res.json({ success: true, data: job });
});
router.post('/exports/:id/retry', verifyToken, (req, res) => {
  const job = reportExportJobs.retry(req.params.id, req.db || defaultDb, req.user);
  if (!job) return res.status(409).json({ success: false, message: 'Only failed exports can be retried.' });
  reportExportAudit.record(req.db || defaultDb, { jobId: job.id, userId: req.user?.id, action: 'retry', exportType: job.type, status: job.status });
  res.status(202).json({ success: true, data: job });
});
router.get('/exports/:id/download', verifyToken, async (req, res) => {
  const job = reportExportJobs.get(req.params.id, req.user);
  if (!job || job.status !== 'completed') return res.status(409).json({ success: false, message: 'Export is not ready.' });
  await reportExportAudit.record(req.db || defaultDb, { jobId: job.id, userId: req.user?.id, action: 'download', exportType: job.type, status: job.status });
  res.download(path.join(reportExportJobs.exportDir, job.filename), `solar-crm-${job.type}-${job.id}.json`);
});

const { engineerReport } = require("../controllers/engineerReportController");
router.get("/engineers", verifyToken, engineerReport);

// Shared executive snapshot used by every report pack. Keeping the metric
// calculation server-side prevents cards, tables and exports drifting apart.
router.get('/overview', verifyToken, async (req, res) => {
  try {
    const data = await require('../services/reportingService').overview(req.db || defaultDb, req.query);
    res.json({ success: true, data });
  } catch (error) {
    console.error('Report overview error:', error);
    res.status(500).json({ success: false, message: 'Report overview unavailable.' });
  }
});

router.get('/analytics', verifyToken, async (req, res) => {
  try {
    const data = await require('../services/reportAnalytics').build(req.db || defaultDb, req.query);
    res.json({ success: true, data });
  } catch (error) {
    console.error('Report analytics error:', error);
    res.status(500).json({ success: false, message: 'Report analytics unavailable.' });
  }
});

router.get('/analytics/predictive', verifyToken, async (req, res) => {
  try {
    const data = await require('../services/reportAnalytics').build(req.db || defaultDb, req.query);
    res.json({ success: true, data: data.predictive || { alerts: [], overdue_invoices: 0 } });
  } catch (error) {
    console.error('Predictive reports error:', error);
    res.status(500).json({ success: false, message: 'Predictive reports unavailable.' });
  }
});

// Filtered drill-down used by report packs. It returns only the fields needed
// for review/export and keeps tenant scoping on req.db.
router.get('/drilldown', verifyToken, async (req, res) => {
  const db = req.db || defaultDb;
  const type = String(req.query.type || 'leads').toLowerCase();
  const search = `%${String(req.query.search || '').slice(0, 80)}%`;
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  try {
    let rows;
    if (type === 'projects') {
      [rows] = await db.query(`SELECT p.id,p.project_number,p.customer_name,p.stage,p.system_capacity_kw,p.updated_at FROM projects p WHERE p.is_deleted=0 AND COALESCE(p.is_test,0)=0${managerScope.linked(db,'p.lead_id')} AND (p.customer_name LIKE ? OR p.project_number LIKE ?) ORDER BY p.updated_at DESC LIMIT ?`, [search, search, limit]);
    } else if (type === 'invoices') {
      [rows] = await db.query(`SELECT i.id,i.invoice_number,i.customer_name,i.gross_total AS total_amount,i.amount_paid AS paid_amount,i.balance_due,i.due_date,i.payment_status AS status FROM invoices i WHERE i.is_deleted=0 AND COALESCE(i.is_test,0)=0${managerScope.linked(db,'i.lead_id')} AND (i.customer_name LIKE ? OR i.invoice_number LIKE ?) ORDER BY i.due_date ASC LIMIT ?`, [search, search, limit]);
    } else {
      [rows] = await db.query(`SELECT l.id,l.lead_code,l.customer_name,l.mobile_number,l.status,l.lead_source,l.required_kw,l.created_at FROM leads l WHERE l.is_deleted=0 AND COALESCE(l.is_test,0)=0${managerScope.lead(db,'l')} AND (l.customer_name LIKE ? OR l.mobile_number LIKE ? OR l.lead_code LIKE ?) ORDER BY l.created_at DESC LIMIT ?`, [search, search, search, limit]);
    }
    res.json({ success: true, data: { type, count: rows.length, rows } });
  } catch (error) {
    console.error('Report drilldown error:', error);
    res.status(500).json({ success: false, message: 'Report drill-down unavailable.' });
  }
});

router.get('/pack', verifyToken, async (req, res) => {
  const db = req.db || defaultDb;
  const type = String(req.query.type || 'executive').toLowerCase();
  const ranges = { executive: ['Leads','Projects','Invoices'], sales: ['Leads'], projects: ['Projects'], financial: ['Invoices'] };
  try {
    const available = ranges[type] || ranges.executive;
    const results = {};
    for (const resource of available) {
      if(resource === 'Invoices') {results.invoices=await require('../services/billingTaxReports').invoicePack(db,500);continue;}
      const key = resource.toLowerCase();
      const table = resource === 'Leads' ? 'leads' : resource === 'Projects' ? 'projects' : 'invoices';
      const fields = table === 'leads'
        ? 'id,lead_code,customer_name,mobile_number,status,lead_source,required_kw,quotation_amount,created_at'
        : table === 'projects'
          ? 'id,project_number,customer_name,stage,system_capacity_kw,assigned_to,created_at,updated_at'
          : 'id,invoice_number,customer_name,customer_type,document_type,gst_applicable,gst_mode,gst_amount,gross_total,amount_paid,balance_due,payment_status,due_date,created_at';
      const alias = table === 'leads' ? 'l' : table === 'projects' ? 'p' : 'i';
      const scope = (table === 'invoices' ? ` AND LOWER(COALESCE(${alias}.status,'')) NOT IN ('draft','cancelled','canceled','void')` : '') + (table === 'leads' ? managerScope.lead(db, alias) : managerScope.linked(db, `${alias}.lead_id`));
      const [rows] = await db.query(`SELECT ${fields.split(',').map(field => field.includes(' AS ') ? field : `${alias}.${field}`).join(',')} FROM ${table} ${alias} WHERE ${alias}.is_deleted=0 AND COALESCE(${alias}.is_test,0)=0${scope} ORDER BY ${alias}.created_at DESC LIMIT 500`);
      results[key] = table === 'invoices' ? rows.filter(row => !['draft','cancelled','canceled','void'].includes(String(row.status || '').toLowerCase())).map(require('../services/billingTaxReports').invoiceValues) : rows;
    }
    res.json({ success: true, data: { pack: type, generated_at: new Date().toISOString(), sections: results } });
  } catch (error) {
    console.error('Report pack error:', error);
    res.status(500).json({ success: false, message: 'Report pack unavailable.' });
  }
});

// 1. Projects Execution Summary & Funnel
router.get("/projects", verifyToken, async (req, res) => {
  try {
    const db = req.db || defaultDb;

    // Get all projects with user name and customer info
    const [projects] = await db.query(`
      SELECT
        p.id,
        p.project_number,
        p.customer_name,
        p.system_capacity_kw,
        p.stage,
        p.installation_start_date,
        p.created_at,
        p.updated_at,
        p.completion_date,
        EXISTS(SELECT 1 FROM project_handover h WHERE h.project_id=p.id AND h.is_deleted=0 AND h.handover_status='Completed') AS handover_completed,
        u.full_name AS assigned_to_name
      FROM projects p
      LEFT JOIN users u ON p.assigned_to = u.id
      WHERE p.is_deleted = 0${managerScope.linked(db,"p.lead_id")}
      ORDER BY p.id DESC
    `);

    // Funnel stage distribution counts (10 Real-world Solar EPC stages)
    const funnelStages = require('../services/subsidyRules').PROJECT_STAGES;

    const funnelCounts = {};
    funnelStages.forEach((stg) => { funnelCounts[stg] = 0; });

    let inProgressCount = 0;
    let completedCount = 0;
    let stalledCount = 0;

    const now = new Date();

    projects.forEach((p) => {
      if (funnelCounts[p.stage] !== undefined) {
        funnelCounts[p.stage]++;
      }

      if (p.handover_completed) {
        completedCount++;
      } else {
        inProgressCount++;
        // If not updated for > 30 days while in progress, consider stalled
        const lastUpdated = new Date(p.updated_at || p.created_at);
        const diffDays = Math.floor((now - lastUpdated) / (1000 * 60 * 60 * 24));
        if (diffDays > 30) {
          stalledCount++;
        }
      }
    });

    return res.json({
      success: true,
      data: {
        total: projects.length,
        inProgress: inProgressCount,
        completed: completedCount,
        stalled: stalledCount,
        funnelCounts,
        projects,
      },
    });
  } catch (error) {
    console.error("Report projects error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
});

// 2. Financial & Invoicing Summary
router.get("/financials", verifyToken, async (req, res) => {
  try {
    const db = req.db || defaultDb;

    let [invoices] = await db.query(`
      SELECT
        id,
        invoice_number,
        customer_name,customer_type,document_type,gst_applicable,gst_mode,gst_amount,gross_total,
        COALESCE(gross_total, 0) AS total_amount,
        COALESCE(amount_paid, 0) AS paid_amount,
        COALESCE(balance_due, 0) AS balance_amount,
        payment_status,
        due_date,
        created_at
      FROM invoices WHERE LOWER(COALESCE(status,'')) NOT IN ('draft','cancelled','canceled','void')${managerScope.linked(db,"invoices.lead_id")}
      ORDER BY id DESC
    `);
    invoices = invoices.map(require('../services/billingTaxReports').invoiceValues);
    const invoiceTaxMetadata = new Map(invoices.map(invoice => [Number(invoice.id),invoice]));
    const collections = require('../services/customerCollections');
    const collectionRows = await collections.all(db, req.user);
    const collectionTotals = collections.totals(collectionRows);
    const linked = collectionRows.flatMap((c) => c.ledger.invoices.map((i) => ({
      ...(invoiceTaxMetadata.get(Number(i.invoice_id)) || {customer_type:'Opening record',gst_amount:0,amount_without_gst:null,amount_with_gst:null}),
      id: i.invoice_id || `customer-${c.id}-${i.key}`, invoice_number: i.invoice_number,
      customer_name: c.customer_name, total_amount: i.final_amount,
      paid_amount: i.total_received, balance_amount: i.balance_due, refund_due: i.refund_due,
      refunds_paid: i.refunds_paid, payment_status: i.balance_due === 0 ? 'Paid' : i.total_received > 0 ? 'Partially Paid' : 'Unpaid',
      due_date: i.next_due_date, created_at: i.invoice_date, days_overdue: i.days_overdue,
    })));
    const linkedIds = new Set(linked.filter((r) => typeof r.id === 'number').map((r) => r.id));
    invoices = [...linked, ...invoices.filter((r) => !linkedIds.has(Number(r.id)))];

    const ledgerSummary = {
      contractTotal: collectionTotals.contract_total, received: collectionTotals.received,
      refundsPaid: collectionTotals.refunds_paid, refundDue: collectionTotals.refund_due,
      outstanding: collectionTotals.outstanding,
    };

    let totalInvoiced = 0;
    let totalCollected = 0;
    let totalOutstanding = 0;
    let totalOverdue = 0;

    const statusCounts = {
      Paid: 0,
      "Partially Paid": 0,
      Unpaid: 0,
    };

    const monthlyRevenue = {};
    const now = new Date();

    // Prepare last 6 months keys (e.g., "Nov 2025", "Dec 2025"...)
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = d.toLocaleString("en-IN", { month: "short", year: "numeric" });
      monthlyRevenue[key] = 0;
    }

    invoices.forEach((inv) => {
      const total = Number(inv.total_amount) || 0;
      const paid = Number(inv.paid_amount) || 0;
      const bal = Number(inv.balance_amount) || (total - paid);

      totalInvoiced += total;
      totalCollected += paid;
      totalOutstanding += bal;

      const dueDate = inv.due_date ? new Date(inv.due_date) : null;
      if (dueDate && dueDate < now && bal > 0) {
        totalOverdue += bal;
      }

      const st = inv.payment_status || (bal <= 0 ? "Paid" : paid > 0 ? "Partially Paid" : "Unpaid");
      if (st === "Paid") statusCounts.Paid++;
      else if (st === "Partially Paid") statusCounts["Partially Paid"]++;
      else statusCounts.Unpaid++;

      if (inv.created_at) {
        const d = new Date(inv.created_at);
        const monthKey = d.toLocaleString("en-IN", { month: "short", year: "numeric" });
        if (monthlyRevenue[monthKey] !== undefined) {
          monthlyRevenue[monthKey] += paid;
        }
      }
    });
    const ageing = { '0-15 days': 0, '16-30 days': 0, '31-60 days': 0, '60+ days': 0, 'No due date': 0 };
    invoices.forEach((inv) => {
      const balance = Math.max(0, Number(inv.balance_amount) || 0);
      if (!balance) return;
      if (!inv.due_date) { ageing['No due date'] += balance; return; }
      const days = Math.max(0, Math.floor((now - new Date(inv.due_date)) / 86400000));
      if (days <= 15) ageing['0-15 days'] += balance;
      else if (days <= 30) ageing['16-30 days'] += balance;
      else if (days <= 60) ageing['31-60 days'] += balance;
      else ageing['60+ days'] += balance;
    });

    return res.json({
      success: true,
      data: {
        totalInvoiced: collectionTotals.contract_total,
        totalCollected: collectionTotals.received,
        totalOutstanding: collectionTotals.outstanding,
        totalOverdue: collectionRows.reduce((sum, r) => sum + r.ledger.invoices.filter((i) => i.days_overdue > 0).reduce((s, i) => s + i.balance_due, 0), 0),
        statusCounts,
        monthlyRevenue: Object.entries(monthlyRevenue).map(([month, amount]) => ({
          month,
          amount,
        })),
        invoices,
        ledgerSummary,
        ageing,
      },
    });
  } catch (error) {
    console.error("Report financials error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
});

// 3. Field Operations Reports (Inspections, Installations, Commissioning, Handovers)
router.get("/field-operations", verifyToken, async (req, res) => {
  try {
    const db = req.db || defaultDb;

    // Check project operations with left joins to modules if tables exist
    const [projects] = await db.query(`
      SELECT
        p.id,
        p.project_number,
        p.customer_name,
        p.stage,
        p.created_at,
        u.full_name AS assigned_to_name
      FROM projects p
      LEFT JOIN users u ON p.assigned_to = u.id
      WHERE p.is_deleted = 0${managerScope.linked(db,"p.lead_id")}
      ORDER BY p.id DESC
    `);

    // Safely query module tables
    let inspectionsMap = {};
    let logsMap = {};
    let commissioningMap = {};
    let finalInspectionMap = {};
    let handoverMap = {};

    try {
      const [rows] = await db.query(`SELECT project_id, status FROM project_inspections WHERE is_deleted = 0`);
      rows.forEach(r => { inspectionsMap[r.project_id] = r.status; });
    } catch (e) {}

    try {
      const [rows] = await db.query(`
        SELECT project_id, phase, progress_percent
        FROM installation_logs
        WHERE is_deleted = 0
        ORDER BY id DESC
      `);
      rows.forEach(r => {
        if (!logsMap[r.project_id]) logsMap[r.project_id] = r;
      });
    } catch (e) {}

    try {
      const [rows] = await db.query(`
        SELECT project_id, overall_result AS overall_status
        FROM project_commissioning
        WHERE is_deleted = 0
      `);
      rows.forEach(r => { commissioningMap[r.project_id] = r.overall_status || "Pass"; });
    } catch (e) {}

    try {
      const [rows] = await db.query(`
        SELECT project_id, inspection_status='Approved' AS punch_list_cleared
        FROM project_final_inspection
        WHERE is_deleted = 0
      `);
      rows.forEach(r => { finalInspectionMap[r.project_id] = r.punch_list_cleared ? "Cleared" : "In Review"; });
    } catch (e) {}

    try {
      const [rows] = await db.query(`
        SELECT project_id, handover_status='Completed' AS is_signed
        FROM project_handover
        WHERE is_deleted = 0
      `);
      rows.forEach(r => { handoverMap[r.project_id] = r.is_signed ? "Signed" : "Draft"; });
    } catch (e) {}

    let inspectionsDone = 0;
    let installationsActive = 0;
    let commissioningPending = 0;
    let handoversComplete = 0;

    const phaseCounts = {
      "Mounting Structure": 0,
      "Panel Installation": 0,
      "Electrical & Wiring": 0,
      "Inverter Installation": 0,
      "Final Testing & Safety": 0,
    };

    const rows = projects.map(p => {
      const inspStatus = inspectionsMap[p.id] || (p.stage === "Pre-Install Inspection" ? "In Progress" : p.stage !== "Order Closed" && p.stage !== "Site Survey" ? "Completed" : "Pending");
      if (inspStatus === "Completed" || inspStatus === "Approved") inspectionsDone++;

      const log = logsMap[p.id];
      let currentPhase = log?.phase || (p.stage === "Installation in Progress" ? "Mounting Structure" : null);
      let installPercent = log ? Number(log.progress_percent) || 0 : p.stage === "Installation in Progress" ? 45 : (p.stage === "Testing & Commissioning" || p.stage === "Final Inspection" || p.stage === "Customer Handover" || p.stage === "Handover Done" || p.stage === "Warranty Period") ? 100 : 0;

      if (p.stage === "Installation in Progress") {
        installationsActive++;
        if (currentPhase && phaseCounts[currentPhase] !== undefined) {
          phaseCounts[currentPhase]++;
        } else {
          phaseCounts["Mounting Structure"]++;
        }
      }

      const commResult = commissioningMap[p.id] || (p.stage === "Testing & Commissioning" ? "Pending Test" : (p.stage === "Final Inspection" || p.stage === "Customer Handover" || p.stage === "Handover Done" || p.stage === "Warranty Period") ? "Pass" : "Not Started");
      if (commResult === "Pending Test" || (p.stage === "Testing & Commissioning" && commResult !== "Pass")) {
        commissioningPending++;
      }

      const finalInsp = finalInspectionMap[p.id] || (p.stage === "Final Inspection" ? "In Review" : (p.stage === "Customer Handover" || p.stage === "Handover Done" || p.stage === "Warranty Period") ? "Cleared" : "Pending");

      const hoStatus = handoverMap[p.id] || (p.stage === "Handover Done" || p.stage === "Warranty Period" ? "Signed" : p.stage === "Customer Handover" ? "In Progress" : "Pending");
      if (hoStatus === "Signed") {
        handoversComplete++;
      }

      return {
        id: p.id,
        project_number: p.project_number,
        customer_name: p.customer_name,
        inspection_status: inspStatus,
        installation_percent: installPercent,
        current_phase: currentPhase || "—",
        commissioning_result: commResult,
        final_inspection: finalInsp,
        handover_status: hoStatus,
        created_at: p.created_at,
      };
    });

    return res.json({
      success: true,
      data: {
        inspectionsDone,
        installationsActive,
        commissioningPending,
        handoversComplete,
        phaseCounts,
        operations: rows,
      },
    });
  } catch (error) {
    console.error("Report field operations error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
});

// 4. AMC & Warranty Reports
router.get("/warranty-amc", verifyToken, async (req, res) => {
  try {
    const db = req.db || defaultDb;

    const [projects] = await db.query(`
      SELECT
        p.id,
        p.project_number,
        p.customer_name,
        p.system_capacity_kw,
        p.created_at
      FROM projects p
      WHERE p.is_deleted = 0${managerScope.linked(db,"p.lead_id")}
      ORDER BY p.id DESC
    `);

    let warrantyMap = {};
    let visitsMap = {};

    try {
      const [wRows] = await db.query(`SELECT * FROM project_warranty_amc WHERE is_deleted = 0`);
      wRows.forEach(w => { warrantyMap[w.project_id] = w; });
    } catch (e) {}

    try {
      const [vRows] = await db.query(`
        SELECT project_id, visit_date, status
        FROM project_service_visits
        WHERE is_deleted = 0
        ORDER BY visit_date DESC
      `);
      vRows.forEach(v => {
        if (!visitsMap[v.project_id]) visitsMap[v.project_id] = [];
        visitsMap[v.project_id].push(v);
      });
    } catch (e) {}

    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    let activeContracts = 0;
    let expiringThisMonth = 0;
    let serviceVisitsThisMonth = 0;
    let pendingVisits = 0;

    const planCounts = {
      Basic: 0,
      Standard: 0,
      Premium: 0,
    };

    const rows = projects.map(p => {
      const w = warrantyMap[p.id];
      const visits = visitsMap[p.id] || [];

      const plan = w?.amc_plan || "Standard";
      const expiry = w?.amc_end_date ? new Date(w.amc_end_date) : null;
      const isExpired = expiry && expiry < now;
      const status = !w ? "Not Configured" : isExpired ? "Expired" : "Active";

      if (status === "Active") {
        activeContracts++;
        if (planCounts[plan] !== undefined) planCounts[plan]++;
      }

      if (expiry && expiry.getMonth() === currentMonth && expiry.getFullYear() === currentYear) {
        expiringThisMonth++;
      }

      const lastVisit = visits[0]?.visit_date || null;
      let nextDueVisit = null;
      if (lastVisit) {
        const lvDate = new Date(lastVisit);
        // Default quarterly visit if not specified
        nextDueVisit = new Date(lvDate.setMonth(lvDate.getMonth() + 3));
      } else if (w?.amc_start_date) {
        const stDate = new Date(w.amc_start_date);
        nextDueVisit = new Date(stDate.setMonth(stDate.getMonth() + 3));
      }

      visits.forEach(v => {
        const vd = new Date(v.visit_date);
        if (vd.getMonth() === currentMonth && vd.getFullYear() === currentYear) {
          serviceVisitsThisMonth++;
        }
        if (v.status === "Pending") {
          pendingVisits++;
        }
      });

      return {
        id: p.id,
        project_number: p.project_number,
        customer_name: p.customer_name,
        system_capacity_kw: p.system_capacity_kw,
        amc_plan: w ? plan : "—",
        amc_amount: w?.amc_amount || 0,
        expiry_date: w?.amc_end_date || null,
        last_visit: lastVisit,
        next_due_visit: nextDueVisit,
        status,
        created_at: p.created_at,
      };
    });

    return res.json({
      success: true,
      data: {
        activeContracts,
        expiringThisMonth,
        serviceVisitsThisMonth,
        pendingVisits,
        planCounts,
        amcList: rows,
      },
    });
  } catch (error) {
    console.error("Report warranty amc error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
