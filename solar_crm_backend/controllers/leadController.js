const duplicates = require('../services/duplicateRecords');
const salesWorkflow = require('../services/salesWorkflow');
const {
  createLead,
  getLeads,
  getLeadById,
  isLeadAccessibleByUser,
  getTeamFollowupsList,
  updateLead,
  updateLeadStatus,
  assignLead,
  addFollowup,
  getFollowups,
  getActivityLogs,
  deleteLead,
  bulkDeleteLeads,
  bulkReassignLeads,
  bulkImportLeads,
  getDateWiseFollowups,
  getBirthdayEvents,
} = require('../models/leadModel');
const nodemailer = require('nodemailer');

const { isUserInManagerTeam } = require('../models/userModel');

const {
  notifyLeadAssigned,
  notifyLeadWon,
  notifyLeadLost,
  notifyStatusChanged,
  notifyBulkImport,
  notifyFollowupAdded,
  notifyLeadCreated,
} = require('../services/notificationService');

const ROLE_SUPER_ADMIN = 1;
const ROLE_MANAGER = 2;
const ROLE_SALES = 3;

// Sales sirf ye fields touch kar sakta hai apni lead pe — customer ka
// naam/number/email/address wagera nahi (data integrity ke liye Admin/Manager tak limited)
const SALES_EDITABLE_FIELDS = [
  'next_action',
  'next_follow_up_time',
  'interest_status',
  'required_kw',
  'remark',
  'priority',
  'next_follow_up_date',
  'site_visit_date',
  'quotation_amount',
];

// ======================================
// Create Lead
// ======================================
const createLeadController = async (req, res) => {
  try {
    const { customer_name, mobile_number, interest_status, required_kw, remark } = req.body;

    if (!customer_name || !mobile_number) {
      return res
        .status(400)
        .json({ success: false, message: 'Customer Name and Mobile Number are required.' });
    }
    if (interest_status === 'Interested' && (!required_kw || Number(required_kw) <= 0)) {
      return res
        .status(400)
        .json({
          success: false,
          message: "Required Solar Capacity in kW is mandatory when status is 'Interested'.",
        });
    }


    await salesWorkflow.ensure(req.db);
    const taskError = salesWorkflow.validTask(
      req.body,
      Number(req.user.role_id) === 3 ? 'New Lead' : req.body.status || 'New Lead'
    );
    if (taskError) return res.status(400).json({ success: false, message: taskError });
    const payload = { ...req.body };
    const roleId = Number(req.user.role_id);

    if (roleId === ROLE_SALES) {
      // Sales apni hi lead bana sakta hai — hamesha khud ko assign hogi,
      // chahe body mein kuch bhi bheja ho. Ye do wajah se zaroori hai:
      // (1) security — Sales kisi aur rep ko assign na kar paye
      // (2) warna lead unassigned reh jayegi aur Sales ke apne scope se
      //     hi gayab ho jayegi (uski query assigned_to = uski id pe chalti hai)
      payload.assigned_to = req.user.id;
      payload.assigned_by = req.user.id;
      payload.status = 'New Lead'; // Sales pipeline-status khud set na kare
    } else if (roleId === ROLE_MANAGER) {
      if (!payload.assigned_to)
        return res
          .status(400)
          .json({ success: false, message: 'Assign this lead to a salesperson in your team.' });
      // Manager sirf apni team ko hi assign kar sake (ye check create-time pe
      // pehle missing tha — sirf /assign endpoint aur edit-form pe tha)
      const inTeam = await isUserInManagerTeam(payload.assigned_to, req.user.id, req.db);
      if (!inTeam) {
        return res.status(403).json({
          success: false,
          message: 'You can only assign leads to your own team members.',
        });
      }
    }

    await require('../models/leadModel').ensureLeadEventColumns(req.db);
    const newLead = await duplicates.locked(req.db, payload, async (connection) =>
      duplicates.transaction(connection, async () => {
        const matches = await duplicates.check(connection, payload, req.user, 'lead');
        const created = await createLead(payload, req.user.id, connection);
        await duplicates.record(connection, 'lead', created.id, matches, payload, req.user);
        return created;
      })
    );

    if (String(payload.status).toLowerCase() === 'won')
      await require('../models/customerModel').createOrLinkCustomerFromLead(
        newLead.id,
        req.user.id,
        req.db
      );
    if (payload.next_follow_up_date) await require('../services/followupMail').safeEnqueue(req.db,newLead.id);
    // Admin ko notify karo
    try {
      const [creatorRows] = await req.db.query('SELECT full_name FROM users WHERE id = ?', [
        req.user.id,
      ]);
      const creatorName = creatorRows?.[0]?.full_name || 'Someone';
      await notifyLeadCreated(
        newLead.id,
        newLead.lead_code,
        payload.customer_name,
        creatorName,
        req.db
      );
    } catch (notifErr) {
      console.error('Notification trigger error in createLead:', notifErr.message);
    }

    return res
      .status(201)
      .json({ success: true, message: 'Lead created successfully.', data: newLead });
  } catch (error) {
    if (!error.status) console.error('Lead operation failed:', error.code || error.name);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Internal Server Error.',
        code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
        duplicates: error.duplicates,
      });
  }
};

// ======================================
// Get All Leads
// ======================================
const getLeadsController = async (req, res) => {
  try {
    const roleId = req.user ? req.user.role_id : null;
    const userId = req.user ? req.user.id : null;
    const result = await require('../services/leadListWorkspace').list(req.db, req.query, roleId, userId, getLeads, duplicates);
    require('../services/leadReference').decorate(result.data,req);
    return res
      .status(200)
      .json({ success: true, message: 'Leads fetched successfully.', ...result });
  } catch (error) {
    if (!error.status) console.error('Lead operation failed:', error.code || error.name);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Internal Server Error.',
        code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
        duplicates: error.duplicates,
      });
  }
};

// ======================================
// Get Lead By ID
// ======================================
const getLeadByIdController = async (req, res) => {
  try {
    const { id } = req.params;
    const roleId = req.user.role_id;
    const userId = req.user.id;

    if (Number(roleId) !== ROLE_SUPER_ADMIN) {
      const allowed = await isLeadAccessibleByUser(id, roleId, userId, req.db);
      if (!allowed)
        return res
          .status(403)
          .json({ success: false, message: 'You do not have access to this lead.' });
    }

    const rows = await getLeadById(id, req.db);
    if (rows.length === 0)
      return res.status(404).json({ success: false, message: 'Lead not found.' });

    require('../services/leadReference').decorate(rows,req);
    await duplicates.decorate(req.db, 'lead', rows);
    await require('../services/leadCardActivity').decorate(req.db, rows, roleId);
    await require('../services/leadAlerts').decorate(req.db, rows);
    return res
      .status(200)
      .json({ success: true, message: 'Lead details fetched successfully.', data: rows[0] });
  } catch (error) {
    if (!error.status) console.error('Lead operation failed:', error.code || error.name);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Internal Server Error.',
        code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
        duplicates: error.duplicates,
      });
  }
};

// ======================================
// NEW — Team-wide Follow-ups List (Manager)
// ======================================
const getTeamFollowupsListController = async (req, res) => {
  try {
    const userId = req.user.id;
    const data = await getTeamFollowupsList(userId, req.db);
    return res
      .status(200)
      .json({ success: true, message: 'Team follow-ups fetched successfully.', data });
  } catch (error) {
    if (!error.status) console.error('Lead operation failed:', error.code || error.name);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Internal Server Error.',
        code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
        duplicates: error.duplicates,
      });
  }
};

// ======================================
// Update Lead (full edit) — Sales role ke liye field-restricted
// ======================================
const updateLeadController = async (req, res) => {
  try {
    const { id } = req.params;
    const roleId = req.user.role_id;
    const userId = req.user.id;

    if (Number(roleId) !== ROLE_SUPER_ADMIN) {
      const allowed = await isLeadAccessibleByUser(id, roleId, userId, req.db);
      if (!allowed)
        return res
          .status(403)
          .json({ success: false, message: 'You do not have access to this lead.' });
    }

    let payload = req.body;

    if (Number(roleId) === ROLE_SALES) {
      const existingRows = await getLeadById(id, req.db);
      if (existingRows.length === 0)
        return res.status(404).json({ success: false, message: 'Lead not found.' });

      const existing = existingRows[0];
      payload = { ...existing }; // baseline DB se
      SALES_EDITABLE_FIELDS.forEach((field) => {
        if (req.body[field] !== undefined) payload[field] = req.body[field];
      });
      // customer_name, mobile_number, email, address, city, state, pincode,
      // solar_requirement, lead_source, assigned_to -> ye sab existing DB value se hi jayenge, chahe
      // Sales ne body mein bhej bhi diye hon, silently ignore ho jayenge
    }

    const { interest_status, required_kw, remark } = payload;

    if (interest_status === 'Interested' && (!required_kw || Number(required_kw) <= 0)) {
      return res
        .status(400)
        .json({
          success: false,
          message: "Required Solar Capacity in kW is mandatory when status is 'Interested'.",
        });
    }


    // NEW: Manager sirf apni team ko hi assign kar sake, generic edit-form se bhi
    // (dedicated /assign endpoint mein pehle se hi ye check tha, ab yahan bhi zaroori hai
    // kyunki updateLead ab assigned_to ko bhi save karta hai)
    if (Number(roleId) === ROLE_MANAGER && payload.assigned_to) {
      const inTeam = await isUserInManagerTeam(payload.assigned_to, userId, req.db);
      if (!inTeam) {
        return res.status(403).json({
          success: false,
          message: 'You can only assign leads to your own team members.',
        });
      }
    }

    await salesWorkflow.ensure(req.db);
    if (req.body.next_action !== undefined || req.body.next_follow_up_time !== undefined) {
      const taskError = salesWorkflow.validTask(payload, payload.status || 'New Lead');
      if (taskError) return res.status(400).json({ success: false, message: taskError });
    }
    const [existingRows] = await req.db.query('SELECT * FROM leads WHERE id=? AND is_deleted=0', [
      id,
    ]);
    if (!existingRows[0])
      return res.status(404).json({ success: false, message: 'Lead not found.' });
    // Reassignment reason is optional. The dedicated assign endpoint records the
    // assignment activity; edit-lead must not block an owner change on an empty note.
    const phonesChanged = ['mobile_number', 'alternate_number'].some(
      (key) =>
        payload[key] !== undefined &&
        String(payload[key] || '') !== String(existingRows[0][key] || '')
    );
    payload = { ...existingRows[0], ...payload };
    await require('../services/leadActivityTimeline').ensure(req.db);
    if (phonesChanged) {
      await require('../models/leadModel').ensureLeadEventColumns(req.db);
      await duplicates.locked(req.db, payload, async (connection) =>
        duplicates.transaction(connection, async () => {
          const matches = await duplicates.check(connection, payload, req.user, 'lead', id);
          await updateLead(id, payload, userId, connection);
          await duplicates.record(connection, 'lead', Number(id), matches, payload, req.user);
        })
      );
    } else await updateLead(id, payload, userId, req.db);
    if (phonesChanged && String(payload.status).toLowerCase() === 'won')
      await require('../models/customerModel').createOrLinkCustomerFromLead(id, userId, req.db);
    const priorAt=require('../services/leadStateSummary').localAt(existingRows[0].next_follow_up_date,existingRows[0].next_follow_up_time);
    const nextAt=require('../services/leadStateSummary').localAt(payload.next_follow_up_date,payload.next_follow_up_time);
    if (nextAt && nextAt!==priorAt) await require('../services/leadActivityEvents').safe(req.db,{key:`followup:scheduled:${id}:${nextAt}`,leadId:Number(id),type:priorAt?'Follow-up Rescheduled':'Follow-up Scheduled',metadata:{previous_follow_up_at:priorAt,next_follow_up_at:nextAt,next_action:payload.next_action,reason:req.body.reason || null},actorId:userId,text:`Next follow-up scheduled for ${nextAt} (IST).`,oldValue:priorAt,newValue:nextAt,notify:false});
    if (nextAt && nextAt!==priorAt) await require('../services/followupMail').safeEnqueue(req.db,id);
    return res.status(200).json({ success: true, message: 'Lead updated successfully.' });
  } catch (error) {
    if (!error.status) console.error('Lead operation failed:', error.code || error.name);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Internal Server Error.',
        code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
        duplicates: error.duplicates,
      });
  }
};

// ======================================
// Update Status — remark/quotation/site-visit validation added
// ======================================
const updateLeadStatusController = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, remark, quotation_amount, site_visit_date } = req.body;
    const roleId = req.user.role_id;
    const userId = req.user.id;

    if (!status) return res.status(400).json({ success: false, message: 'Status is required.' });

    if (Number(roleId) !== ROLE_SUPER_ADMIN) {
      const allowed = await isLeadAccessibleByUser(id, roleId, userId, req.db);
      if (!allowed)
        return res
          .status(403)
          .json({ success: false, message: 'You do not have access to this lead.' });
    }

    const existingRows = await getLeadById(id, req.db);
    if (existingRows.length === 0)
      return res.status(404).json({ success: false, message: 'Lead not found.' });
    const existing = existingRows[0];

    if (status === 'Quotation Sent') {
      const effectiveAmount = quotation_amount ?? existing.quotation_amount;
      if (!effectiveAmount || Number(effectiveAmount) <= 0) {
        return res
          .status(400)
          .json({
            success: false,
            message: "Quotation amount is mandatory when status is 'Quotation Sent'.",
          });
      }
    }

    if (status === 'Site Visit Scheduled') {
      const effectiveDate = site_visit_date || existing.site_visit_date;
      if (!effectiveDate) {
        return res
          .status(400)
          .json({
            success: false,
            message: "Site visit date is mandatory when status is 'Site Visit Scheduled'.",
          });
      }
    }

    await require('../services/leadActivityTimeline').ensure(req.db);
    const canonicalStatus = await require('../services/leadStateSummary').validateChange(req.db, existing, status, remark);
    await updateLeadStatus(id, { ...req.body, status: canonicalStatus }, userId, req.db);

    // Status ke hisaab se notify karo
    try {
      const leadRows = await getLeadById(id, req.db);
      const lead = leadRows[0];
      if (lead) {
        if (status === 'Won') {
          await notifyLeadWon(id, lead.lead_code, lead.customer_name, lead.manager_id);
        } else if (status === 'Lost' || status === 'Not Interested') {
          await notifyLeadLost(id, lead.lead_code, lead.customer_name, lead.manager_id);
        } else {
          await notifyStatusChanged(
            id,
            lead.lead_code,
            lead.customer_name,
            status,
            lead.manager_id
          );
        }
      }
    } catch (notifErr) {
      console.error('Notification trigger error in updateLeadStatus:', notifErr.message);
    }

    return res.status(200).json({ success: true, message: 'Lead status updated successfully.' });
  } catch (error) {
    if (!error.status) console.error('Lead operation failed:', error.code || error.name);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Internal Server Error.',
        code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
        duplicates: error.duplicates,
      });
  }
};

// ======================================
// Assign Lead
// ======================================
const assignLeadController = async (req, res) => {
  try {
    const { id } = req.params;
    const { assigned_to } = req.body;
    const roleId = req.user.role_id;
    const userId = req.user.id;

    if (!assigned_to)
      return res.status(400).json({ success: false, message: 'assigned_to user ID is required.' });

    if (Number(roleId) === ROLE_MANAGER) {
      const inTeam = await isUserInManagerTeam(assigned_to, userId, req.db);
      if (!inTeam) {
        return res
          .status(403)
          .json({
            success: false,
            message: 'Unauthorized: You can only assign leads to your own team members.',
          });
      }
    }

    await assignLead(id, assigned_to, userId, req.db, req.body.reason);

    // Sales ko notify karo
    try {
      const leadRows = await getLeadById(id, req.db);
      const lead = leadRows[0];
      if (lead) {
        await notifyLeadAssigned(id, assigned_to, lead.lead_code, lead.customer_name);
      }
    } catch (notifErr) {
      console.error('Notification trigger error in assignLead:', notifErr.message);
    }

    return res.status(200).json({ success: true, message: 'Lead assigned successfully.' });
  } catch (error) {
    if (!error.status) console.error('Lead operation failed:', error.code || error.name);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Internal Server Error.',
        code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
        duplicates: error.duplicates,
      });
  }
};

// ======================================
// NEW — Bulk Reassign (Offboarding)
// ======================================
const bulkReassignController = async (req, res) => {
  try {
    const { from_user_id, to_user_id } = req.body;
    const roleId = req.user.role_id;
    const userId = req.user.id;

    if (!from_user_id || !to_user_id) {
      return res
        .status(400)
        .json({ success: false, message: 'from_user_id and to_user_id are required.' });
    }
    if (String(from_user_id) === String(to_user_id)) {
      return res
        .status(400)
        .json({ success: false, message: 'Source and destination user cannot be the same.' });
    }

    if (Number(roleId) === ROLE_MANAGER) {
      const [fromInTeam, toInTeam] = await Promise.all([
        isUserInManagerTeam(from_user_id, userId, req.db),
        isUserInManagerTeam(to_user_id, userId, req.db),
      ]);
      if (!fromInTeam || !toInTeam) {
        return res
          .status(403)
          .json({ success: false, message: 'Both users must be in your team.' });
      }
    }

    const result = await bulkReassignLeads(from_user_id, to_user_id, userId, req.db);
    return res.status(200).json({
      success: true,
      message: `${result.reassignedCount} lead(s) reassigned successfully.`,
      data: result,
    });
  } catch (error) {
    if (!error.status) console.error('Lead operation failed:', error.code || error.name);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Internal Server Error.',
        code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
        duplicates: error.duplicates,
      });
  }
};

// ======================================
// NEW — Bulk Import Leads (CSV/Excel Upload)
// ======================================
const bulkImportLeadsController = async (req, res) => {
  try {
    const { leads: rows } = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ success: false, message: 'No leads provided for import.' });
    }

    const result = await require('../services/duplicateImport').run(
      req.db,
      rows,
      req.user,
      req.body
    );

    // Admin ko notify karo
    try {
      await notifyBulkImport(req.user.id, result.imported, result.failed, req.db);
    } catch (notifErr) {
      console.error('Notification trigger error in bulkImportLeads:', notifErr.message);
    }

    return res.status(200).json({
      success: true,
      message: `${result.imported} lead(s) imported, ${result.failed} failed.`,
      data: result,
    });
  } catch (error) {
    if (!error.status) console.error('Lead operation failed:', error.code || error.name);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Internal Server Error.',
        code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
        duplicates: error.duplicates,
      });
  }
};

// ======================================
// Add Follow-up
// ======================================
const addFollowupController = async (req, res) => {
  try {
    const { id } = req.params;
    const { note } = req.body;
    const roleId = req.user.role_id;
    const userId = req.user.id;

    if ((!note || !note.trim()) && !req.body.call_outcome && !req.body.next_action && !req.body.next_follow_up_date && !req.body.follow_up_date)
      return res.status(400).json({ success: false, message: 'Enter a note or log an outcome and next action.' });

    if (Number(roleId) !== ROLE_SUPER_ADMIN) {
      const allowed = await isLeadAccessibleByUser(id, roleId, userId, req.db);
      if (!allowed)
        return res
          .status(403)
          .json({ success: false, message: 'You do not have access to this lead.' });
    }

    if (req.body.follow_up_date || req.body.next_follow_up_date || req.body.status_after_followup) {
      await salesWorkflow.ensure(req.db);
      const rows = await getLeadById(id, req.db);
      const existing = rows[0] || {};
      const taskError = salesWorkflow.validTask(
        {
          ...existing,
          ...req.body,
          next_follow_up_date:
            req.body.follow_up_date ||
            req.body.next_follow_up_date ||
            String(existing.next_follow_up_date || '').slice(0, 10),
        },
        req.body.status_after_followup || existing.status
      );
      if (taskError)
        return res
          .status(400)
          .json({
            success: false,
            message: taskError + ' Open Log outcome / reschedule to complete the schedule.',
          });
    }
    await addFollowup(id, req.body, userId, req.db);
    if (req.body.follow_up_date || req.body.next_follow_up_date) await require('../services/followupMail').safeEnqueue(req.db,id);

    // Manager ko notify karo
    try {
      const leadRows = await getLeadById(id, req.db);
      const lead = leadRows[0];
      if (lead && lead.manager_id) {
        await notifyFollowupAdded(id, lead.lead_code, lead.customer_name, lead.manager_id, req.db);
      }
    } catch (notifErr) {
      console.error('Notification trigger error in addFollowup:', notifErr.message);
    }

    return res.status(201).json({ success: true, message: 'Follow-up added successfully.' });
  } catch (error) {
    if (!error.status) console.error('Lead operation failed:', error.code || error.name);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Internal Server Error.',
        code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
        duplicates: error.duplicates,
      });
  }
};

// ======================================
// Get Follow-ups
// ======================================
const getFollowupsController = async (req, res) => {
  try {
    if (![1, 2, 3].includes(Number(req.user.role_id))) {
      return res.status(403).json({ success: false, message: 'Commercial follow-ups are restricted to the sales hierarchy.' });
    }
    const { id } = req.params;
    const roleId = req.user.role_id;
    const userId = req.user.id;

    if (Number(roleId) !== ROLE_SUPER_ADMIN) {
      const allowed = await isLeadAccessibleByUser(id, roleId, userId, req.db);
      if (!allowed)
        return res
          .status(403)
          .json({ success: false, message: 'You do not have access to this lead.' });
    }

    const data = await getFollowups(id, req.db);
    return res
      .status(200)
      .json({ success: true, message: 'Follow-ups fetched successfully.', data });
  } catch (error) {
    if (!error.status) console.error('Lead operation failed:', error.code || error.name);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Internal Server Error.',
        code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
        duplicates: error.duplicates,
      });
  }
};

// ======================================
// Get Activity Logs
// ======================================
const getActivityLogsController = async (req, res) => {
  try {
    const { id } = req.params;
    const roleId = req.user.role_id;
    const userId = req.user.id;

    if (Number(roleId) !== ROLE_SUPER_ADMIN) {
      const allowed = await isLeadAccessibleByUser(id, roleId, userId, req.db);
      if (!allowed)
        return res
          .status(403)
          .json({ success: false, message: 'You do not have access to this lead.' });
    }

    if (![1,2,3].includes(Number(roleId))) return res.sendStatus(403);
    await require('../services/leadActivityEvents').drain(req.db,[id]);
    const data = await require('../services/leadActivityTimeline').timeline(req.db, id, {
      roleId,
      page: req.query.page,
      limit: req.query.limit,
      filter: String(req.query.filter || 'all').toLowerCase(),
    });
    return res
      .status(200)
      .json({ success: true, message: 'Activity logs fetched successfully.', data });
  } catch (error) {
    if (!error.status) console.error('Lead operation failed:', error.code || error.name);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Internal Server Error.',
        code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
        duplicates: error.duplicates,
      });
  }
};

// ======================================
// Delete Lead — Admin-only (route-gated)
// ======================================
const deleteLeadController = async (req, res) => {
  try {
    const { id } = req.params;
    await deleteLead(id, req.user.id, req.db);
    return res.status(200).json({ success: true, message: 'Lead deleted successfully.' });
  } catch (error) {
    if (!error.status) console.error('Lead operation failed:', error.code || error.name);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Internal Server Error.',
        code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
        duplicates: error.duplicates,
      });
  }
};

// ======================================
// Bulk Delete Leads — Admin / Manager
// ======================================
const bulkDeleteLeadsController = async (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res
        .status(400)
        .json({ success: false, message: 'Please provide an array of lead IDs to delete.' });
    }
    await bulkDeleteLeads(ids, req.user.id, req.db);
    return res
      .status(200)
      .json({ success: true, message: `${ids.length} leads deleted successfully.` });
  } catch (error) {
    console.error('bulkDeleteLeadsController error:', error);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Internal Server Error.',
        code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
        duplicates: error.duplicates,
      });
  }
};

// ======================================
// Date-Wise Follow-ups (Calendar / Today / Overdue / Upcoming)
// ======================================
const getDateWiseFollowupsController = async (req, res) => {
  try {
    const roleId = req.user.role_id;
    const userId = req.user.id;
    const result = await getDateWiseFollowups(req.query, roleId, userId, req.db);
    return res.status(200).json({
      success: true,
      message: 'Date-wise followups fetched successfully.',
      ...result,
    });
  } catch (error) {
    console.error('getDateWiseFollowupsController error:', error);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Internal Server Error.',
        code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
        duplicates: error.duplicates,
      });
  }
};

// ======================================
// Birthdays & Anniversary Celebrations
// ======================================
const getBirthdayEventsController = async (req, res) => {
  try {
    const roleId = req.user.role_id;
    const userId = req.user.id;
    const result = await getBirthdayEvents(req.query, roleId, userId, req.db);
    return res.status(200).json({
      success: true,
      message: 'Birthday & anniversary events fetched successfully.',
      ...result,
    });
  } catch (error) {
    console.error('getBirthdayEventsController error:', error);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Internal Server Error.',
        code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
        duplicates: error.duplicates,
      });
  }
};

// ======================================
// Send Greeting Wish (WhatsApp link / Email)
// ======================================
const sendClientWishController = async (req, res) => {
  try {
    const {lead_id,channel='whatsapp',custom_message,card_image,subject}=req.body;
    const wish_type=req.body.wish_type||req.body.event_type||'birthday';
    if(!lead_id||!['birthday','anniversary'].includes(wish_type))return res.status(400).json({success:false,message:'Choose a lead and valid greeting type.'});
    if(Number(req.user.role_id)!==ROLE_SUPER_ADMIN&&!await isLeadAccessibleByUser(lead_id,req.user.role_id,req.user.id,req.db))return res.status(403).json({success:false,message:'You do not have access to this lead.'});
    const leadRows = await getLeadById(lead_id, req.db);
    if (!leadRows || leadRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Lead not found.' });
    }
    const lead = leadRows[0];

    const eventName = wish_type === 'anniversary' ? 'Anniversary' : 'Birthday';
    const defaultText =
      custom_message ||
      `☀️ Dear ${lead.customer_name},\n\nWishing you a very joyful and blessed Happy ${eventName}! 🎉\n\nMay your year ahead be full of prosperity, good health, and bright green energy! ⚡\n\nWarm regards,\nSolar CRM Team`;

    if (channel === 'whatsapp') {
      const cleanPhone = String(lead.mobile_number || '').replace(/\D/g, '');
      const fullPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
      const encodedMsg = encodeURIComponent(defaultText);
      const whatsappUrl = `https://wa.me/${fullPhone}?text=${encodedMsg}`;

      // Log activity
      await req.db.query(
        `INSERT INTO lead_activity_logs (lead_id, action_type, remark, performed_by) VALUES (?, ?, ?, ?)`,
        [lead_id, `${eventName} Greeting Prepared`, `${eventName} greeting prepared for WhatsApp`, req.user.id]
      ).catch(error=>console.error('Greeting history deferred:',error.code||error.name));

      return res.status(200).json({
        success: true,
        message: `${eventName} WhatsApp link generated.`,
        whatsapp_url: whatsappUrl,
        message_text: defaultText,
      });
    }

    if (channel === 'email') {
      if (!lead.email) {
        return res
          .status(400)
          .json({ success: false, message: 'Lead does not have an email address.' });
      }

      await require('../services/greetingMail').send({db:req.db,lead,type:wish_type,message:custom_message,cardImage:card_image,subject});

      // Log activity
      await req.db.query(
        `INSERT INTO lead_activity_logs (lead_id, action_type, remark, performed_by) VALUES (?, ?, ?, ?)`,
        [lead_id, `${eventName} Email Sent`, `${eventName} greeting email sent to ${lead.email}`, req.user.id]
      ).catch(error=>console.error('Greeting history deferred:',error.code||error.name));

      return res.status(200).json({
        success: true,
        message: `${eventName} email greeting sent successfully.`,
      });
    }

    return res
      .status(400)
      .json({ success: false, message: "Invalid channel specified. Use 'email' or 'whatsapp'." });
  } catch (error) {
    console.error('sendClientWishController error:', error);
    return res
      .status(error.status||502)
      .json({ success: false, message: error.status?error.message:'Email could not be sent. Please try again or check the system mail configuration.' });
  }
};

const editActivityRemark = async (req, res) => {
  try {
    if (![1, 2, 3].includes(Number(req.user.role_id)) || (Number(req.user.role_id) !== 1 && !await isLeadAccessibleByUser(req.params.id, req.user.role_id, req.user.id, req.db))) {
      return res.status(403).json({ success: false, message: 'You do not have access to edit this activity.' });
    }
    await require('../services/leadActivityTimeline').editRemark(req.db, req.params.id, req.params.entryId, req.user.id, req.body.text);
    res.json({ success: true });
  } catch (error) { res.status(error.status || 500).json({ success: false, message: error.status ? error.message : 'Could not edit remark.' }); }
};
module.exports = {
  editActivityRemark,
  createLead: createLeadController,
  getLeads: getLeadsController,
  getLeadById: getLeadByIdController,
  getTeamFollowupsList: getTeamFollowupsListController,
  updateLead: updateLeadController,
  updateLeadStatus: updateLeadStatusController,
  assignLead: assignLeadController,
  bulkReassign: bulkReassignController,
  bulkImport: bulkImportLeadsController,
  addFollowup: addFollowupController,
  getFollowups: getFollowupsController,
  getActivityLogs: getActivityLogsController,
  deleteLead: deleteLeadController,
  bulkDeleteLeads: bulkDeleteLeadsController,
  getDateWiseFollowups: getDateWiseFollowupsController,
  getBirthdayEvents: getBirthdayEventsController,
  sendClientWish: sendClientWishController,
};
