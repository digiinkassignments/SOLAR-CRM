const managerVisibility = require('../utils/managerScope');
const { db: defaultDb } = require('../config/db');

const ROLE_SUPER_ADMIN = 1;
const ROLE_MANAGER = 2;
const ROLE_SALES = 3;
const ROLE_SITE_ENGINEER = 4;

// ======================================
// Helper: Ensure Lead Birthday & Anniversary Columns Exist
// ======================================
let columnsChecked = false;
const ensureLeadEventColumns = async (db = defaultDb) => {
  if (columnsChecked) return;
  try {
    const [cols] = await db.query("SHOW COLUMNS FROM leads LIKE 'dob'");
    if (cols.length === 0) {
      await db.query('ALTER TABLE leads ADD COLUMN dob DATE DEFAULT NULL AFTER email');
      await db.query('ALTER TABLE leads ADD COLUMN anniversary_date DATE DEFAULT NULL AFTER dob');
      await db.query('ALTER TABLE leads ADD KEY idx_leads_dob (dob)');
    }
    columnsChecked = true;
  } catch (err) {
    // Ignore if table doesn't exist yet
  }
};

// ======================================
// 1. Create Lead
// ======================================
const createLead = async (data, createdBy, db = defaultDb) => {
  await ensureLeadEventColumns(db);
  const {
    customer_name,
    mobile_number,
    alternate_number,
    email,
    dob,
    anniversary_date,
    address,
    city,
    state,
    pincode,
    solar_requirement,
    interest_status,
    required_kw,
    remark,
    lead_source,
    priority,
    status,
    assigned_to,
    assigned_by,
    next_follow_up_date,
    site_visit_date,
    quotation_amount,
  } = data;

  const [result] = await db.query(
    `
    INSERT INTO leads (
      lead_code, customer_name, mobile_number, alternate_number, email,
      dob, anniversary_date, address, city, state, pincode,
      solar_requirement, interest_status, required_kw, remark,
      lead_source, priority, status, assigned_to, assigned_by,
      created_by, next_follow_up_date, site_visit_date, quotation_amount, next_action, next_follow_up_time
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      'TMP' + require('crypto').randomBytes(8).toString('hex'),
      customer_name,
      mobile_number,
      alternate_number || null,
      email || null,
      dob || null,
      anniversary_date || null,
      address || null,
      city || null,
      state || null,
      pincode || null,
      solar_requirement || 'Residential',
      interest_status || 'Pending',
      required_kw || null,
      remark || null,
      lead_source || 'Other',
      priority || 'Medium',
      status || 'New Lead',
      assigned_to || null,
      assigned_by || (assigned_to ? createdBy : null),
      createdBy,
      next_follow_up_date || null,
      site_visit_date || null,
      quotation_amount || null,
      data.next_action || null,
      data.next_follow_up_time || null,
    ]
  );

  const leadId = result.insertId;
  const leadCode = `LD${String(leadId).padStart(6, '0')}`;

  await db.query(`UPDATE leads SET lead_code=? WHERE id=?`, [leadCode, leadId]);

  if (assigned_to) {
    await db.query(
      `INSERT INTO lead_assignments (lead_id, assigned_to, assigned_by) VALUES (?, ?, ?)`,
      [leadId, assigned_to, assigned_by || createdBy]
    );
  }

  await db.query(
    `INSERT INTO lead_activity_logs (lead_id, action_type, new_value, remark, performed_by,metadata)
     VALUES (?, 'Lead Created', ?, 'New lead registered', ?,?)`,
    [leadId, leadCode, createdBy, JSON.stringify({source:lead_source || null,initial_note:remark || null})]
  );

  if (!db.deferCustomerLink && String(status).toLowerCase() === 'won') {
    try {
      const customerModel = require('./customerModel');
      await customerModel.createOrLinkCustomerFromLead(leadId, createdBy, db);
    } catch (custErr) {
      console.error('[createLead] Auto customer creation on Won error:', custErr);
    }
  }

  // 🎯 SAVE DYNAMIC CUSTOM FIELDS
  if (data.custom_fields && typeof data.custom_fields === 'object') {
    for (const [fieldId, val] of Object.entries(data.custom_fields)) {
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        try {
          await db.query(
            `INSERT INTO lead_custom_values (lead_id, field_id, value) VALUES (?, ?, ?)`,
            [leadId, Number(fieldId), String(val).trim()]
          );
        } catch (cfErr) {
          console.error('[createLead] Error saving custom field:', cfErr.message);
        }
      }
    }
  }

  return { id: leadId, lead_code: leadCode };
};

// ======================================
// 2. Get All Leads (Paginated + Filtered) — FIXED: role_id based, fail-closed
// ======================================
const getLeads = async (params, roleId, userId, db = defaultDb) => {
  if (params.followup_filter === 'missing') await require('../services/salesWorkflow').ensure(db);
  const {
    page = 1,
    limit = 10,
    search = '',
    status = '',
    priority = '',
    lead_source = '',
    assigned_to = '',
    manager_id = '',
    solar_requirement = '',
    capacity_range = '',
    date_from = '',
    date_to = '',
    sort_by = 'newest',
    visit_filter = '',
    followup_filter = '',
    calendar_filter = '',
    calendar_date = '',
  } = params;

  const safePage = Math.max(1, Math.floor(Number(page) || 1));
  const safeLimit = Math.min(200, Math.max(1, Math.floor(Number(limit) || 10)));
  const offset = (safePage - 1) * safeLimit;
  const role = Number(roleId);
  let whereConditions = ['l.is_deleted = 0'];
  let queryParams = [];

  // Role-based Scoping — role_id based now, not role_name string
  if (role === ROLE_SALES) {
    whereConditions.push('(l.assigned_to = ? OR l.created_by = ?)');
    queryParams.push(userId, userId);
  } else if (role === ROLE_MANAGER) {
    whereConditions.push(
      `(l.assigned_to = ? OR l.assigned_to IN (SELECT id FROM users WHERE manager_id = ? AND role_id=3 AND is_deleted=0) OR ${managerVisibility.metaLead("l")})`
    );
    queryParams.push(userId, userId);
  } else if (role !== ROLE_SUPER_ADMIN) {
    // Unrecognized role -> show NOTHING (fail-closed, not fail-open)
    whereConditions.push('1 = 0');
  }

  if (search) {
    whereConditions.push(
      `(l.lead_code LIKE ? OR l.customer_name LIKE ? OR l.mobile_number LIKE ? OR l.city LIKE ? OR l.email LIKE ?)`
    );
    const term = `%${search}%`;
    queryParams.push(term, term, term, term, term);
  }
  if (status) {
    whereConditions.push('l.status = ?');
    queryParams.push(status);
  }
  if (priority) {
    whereConditions.push('l.priority = ?');
    queryParams.push(priority);
  }
  if (lead_source) {
    if (String(lead_source).trim().toLowerCase() === 'meta ads') {
      whereConditions.push(managerVisibility.metaLead('l'));
    } else {
      whereConditions.push('l.lead_source = ?');
      queryParams.push(lead_source);
    }
  }
  if (role === ROLE_SUPER_ADMIN && params.workspace_scope === 'mine') {
    whereConditions.push('(l.assigned_to = ? OR l.assigned_to IS NULL)');
    queryParams.push(userId);
  }
  if (assigned_to) {
    whereConditions.push('l.assigned_to = ?');
    queryParams.push(assigned_to);
  }
  if (manager_id) {
    whereConditions.push('u_assignee.manager_id = ?');
    queryParams.push(manager_id);
  }

  if (visit_filter === 'upcoming')
    whereConditions.push(
      "(l.site_visit_date >= CURDATE() OR l.status = 'Site Survey Scheduled') AND l.status NOT IN ('Won','Lost','Invalid','Not Interested')"
    );
  if (followup_filter === 'missing')
    whereConditions.push(
      "l.status NOT IN ('Won','Lost','Invalid','Not Interested') AND (l.next_follow_up_date IS NULL OR l.next_action IS NULL OR l.next_action='' OR l.next_follow_up_time IS NULL)"
    );
  if (calendar_filter) {
    const today = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const target = /^\d{4}-\d{2}-\d{2}$/.test(calendar_date) ? calendar_date : today;
    whereConditions.push("l.status NOT IN ('Won','Lost','Invalid','Not Interested')");
    if (['today','date','overdue','upcoming'].includes(calendar_filter)) {
      const op = calendar_filter==='overdue' ? '<' : calendar_filter==='upcoming' ? '>' : '=';
      whereConditions.push(`DATE(l.next_follow_up_date) ${op} ?`); queryParams.push(target);
    } else if (calendar_filter==='not_set') whereConditions.push('l.next_follow_up_date IS NULL');
    else if (calendar_filter==='all') whereConditions.push("(l.next_follow_up_date IS NOT NULL OR EXISTS (SELECT 1 FROM lead_followups cf WHERE cf.lead_id=l.id AND cf.followup_type NOT IN ('Note','Manual Remark')))");
    else throw Object.assign(new Error('Invalid follow-up filter.'),{status:400});
  }
  if (solar_requirement) {
    whereConditions.push('l.solar_requirement = ?');
    queryParams.push(solar_requirement);
  }
  const capacityConditions = {
    '1-3': 'l.required_kw >= 1 AND l.required_kw <= 3',
    '3-5': 'l.required_kw > 3 AND l.required_kw <= 5',
    '5-10': 'l.required_kw > 5 AND l.required_kw <= 10',
    '10+': 'l.required_kw > 10',
  };
  if (Object.prototype.hasOwnProperty.call(capacityConditions, capacity_range))
    whereConditions.push(`(${capacityConditions[capacity_range]})`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(date_from)) {
    whereConditions.push('l.created_at >= ?');
    queryParams.push(date_from);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(date_to)) {
    whereConditions.push('l.created_at < DATE_ADD(?, INTERVAL 1 DAY)');
    queryParams.push(date_to);
  }
  const ordering = {
    newest: 'l.created_at DESC, l.id DESC',
    oldest: 'l.created_at ASC, l.id ASC',
    name_asc: 'l.customer_name ASC, l.id ASC',
    name_desc: 'l.customer_name DESC, l.id DESC',
    kw_high: 'l.required_kw DESC, l.id DESC',
  };
  const orderBy = Object.prototype.hasOwnProperty.call(ordering, sort_by)
    ? ordering[sort_by]
    : ordering.newest;

  const whereClause = `WHERE ${whereConditions.join(' AND ')}`;

  const [countRows] = await db.query(
    `SELECT COUNT(*) AS total FROM leads l
     LEFT JOIN users u_assignee ON l.assigned_to = u_assignee.id
     ${whereClause}`,
    queryParams
  );
  const total = countRows[0].total;

  const [rows] = await db.query(
    `
    SELECT 
      l.*,
      COALESCE(latest_lf.note, l.remark) AS remark,
      l.remark AS initial_remark,
      latest_lf.note AS latest_followup_note,
      latest_lf.created_at AS latest_followup_at,
      latest_lf.followup_type AS latest_followup_type,
      u_lf.full_name AS latest_followup_by_name,
      COALESCE(lf_count.total_followups, 0) AS total_followups,
      u_assignee.full_name AS assigned_to_name,
      u_assigner.full_name AS assigned_by_name,
      u_creator.full_name AS created_by_name
    FROM leads l
    LEFT JOIN users u_assignee ON l.assigned_to = u_assignee.id
    LEFT JOIN users u_assigner ON l.assigned_by = u_assigner.id
    LEFT JOIN users u_creator ON l.created_by = u_creator.id
    LEFT JOIN (
      SELECT lf1.lead_id, lf1.note, lf1.created_at, lf1.followup_type, lf1.created_by
      FROM lead_followups lf1
      INNER JOIN (
        SELECT lead_id, MAX(id) AS max_id
        FROM lead_followups
        GROUP BY lead_id
      ) lf2 ON lf1.id = lf2.max_id
    ) latest_lf ON latest_lf.lead_id = l.id
    LEFT JOIN users u_lf ON latest_lf.created_by = u_lf.id
    LEFT JOIN (
      SELECT lead_id, COUNT(*) AS total_followups
      FROM lead_followups
      GROUP BY lead_id
    ) lf_count ON lf_count.lead_id = l.id
    ${whereClause}
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?
    `,
    [...queryParams, safeLimit, offset]
  );

  return { total, page: safePage, limit: safeLimit, data: rows };
};

// ======================================
// 3. Get Lead By ID
// ======================================
const getLeadById = async (id, db = defaultDb) => {
  const [rows] = await db.query(
    `
    SELECT 
      l.*,
      COALESCE(latest_lf.note, l.remark) AS remark,
      l.remark AS initial_remark,
      latest_lf.note AS latest_followup_note,
      latest_lf.created_at AS latest_followup_at,
      latest_lf.followup_type AS latest_followup_type,
      u_lf.full_name AS latest_followup_by_name,
      COALESCE(lf_count.total_followups, 0) AS total_followups,
      u_assignee.full_name AS assigned_to_name,
      u_assigner.full_name AS assigned_by_name,
      u_creator.full_name AS created_by_name
    FROM leads l
    LEFT JOIN users u_assignee ON l.assigned_to = u_assignee.id
    LEFT JOIN users u_assigner ON l.assigned_by = u_assigner.id
    LEFT JOIN users u_creator ON l.created_by = u_creator.id
    LEFT JOIN (
      SELECT lf1.lead_id, lf1.note, lf1.created_at, lf1.followup_type, lf1.created_by
      FROM lead_followups lf1
      INNER JOIN (
        SELECT lead_id, MAX(id) AS max_id
        FROM lead_followups
        GROUP BY lead_id
      ) lf2 ON lf1.id = lf2.max_id
    ) latest_lf ON latest_lf.lead_id = l.id
    LEFT JOIN users u_lf ON latest_lf.created_by = u_lf.id
    LEFT JOIN (
      SELECT lead_id, COUNT(*) AS total_followups
      FROM lead_followups
      GROUP BY lead_id
    ) lf_count ON lf_count.lead_id = l.id
    WHERE l.id = ? AND l.is_deleted = 0
    `,
    [id]
  );

  if (rows && rows[0]) {
    try {
      const [customVals] = await db.query(
        `SELECT lcv.field_id, lcv.value, cf.field_name, cf.field_type
         FROM lead_custom_values lcv
         JOIN custom_fields cf ON cf.id = lcv.field_id
         WHERE lcv.lead_id = ?`,
        [id]
      );
      rows[0].custom_fields = {};
      customVals.forEach((cv) => {
        rows[0].custom_fields[cv.field_id] = cv.value;
      });
      rows[0].custom_field_details = customVals;
    } catch (_) {}
  }

  return rows;
};

// ======================================
// 3b. Ownership Guard (Sales/Manager access check for a single lead)
// ======================================
const isLeadAccessibleByUser = async (leadId, roleId, userId, db = defaultDb) => {
  const role = Number(roleId);
  if (role === ROLE_SUPER_ADMIN) return true;

  if (role === ROLE_SALES) {
    const [rows] = await db.query(
      `SELECT id FROM leads WHERE id = ? AND (assigned_to = ? OR created_by = ?) AND is_deleted = 0`,
      [leadId, userId, userId]
    );
    return rows.length > 0;
  }

  if (role === ROLE_SITE_ENGINEER) {
    const [rows] = await db.query(
      `SELECT l.id FROM leads l
       LEFT JOIN site_surveys s ON s.lead_id = l.id
       WHERE l.id = ? AND l.is_deleted = 0 AND (s.assigned_engineer_id = ? OR s.created_by = ? OR l.assigned_to = ? OR l.created_by = ?)`,
      [leadId, userId, userId, userId, userId]
    );
    return rows.length > 0;
  }

  if (role === ROLE_MANAGER) {
    const [rows] = await db.query(
      `
      SELECT l.id FROM leads l
      LEFT JOIN users u ON l.assigned_to = u.id
      WHERE l.id = ? AND l.is_deleted = 0
        AND (l.assigned_to = ? OR (u.manager_id = ? AND u.role_id=3 AND u.is_deleted=0) OR ${managerVisibility.metaLead("l")})
      `,
      [leadId, userId, userId]
    );
    return rows.length > 0;
  }

  return false;
};

// ======================================
// 3c. Get Team-wide Follow-ups List (Manager)
// Returns every lead (assigned to their team, to themself, or created by them)
// that has a next_follow_up_date set, along with the latest follow-up note.
// ======================================
const getTeamFollowupsList = async (managerId, db = defaultDb) => {
  const [rows] = await db.query(
    `
    SELECT
      l.id, l.lead_code, l.customer_name, l.mobile_number AS phone,
      l.next_follow_up_date, l.status AS lead_status,
      u.id AS assigned_to, u.full_name AS assigned_to_name,
      lf.note AS latest_remark, lf.followup_type AS latest_type, lf.created_at AS latest_followup_at
    FROM leads l
    LEFT JOIN users u ON l.assigned_to = u.id
    LEFT JOIN (
      SELECT f1.lead_id, f1.note, f1.followup_type, f1.created_at
      FROM lead_followups f1
      INNER JOIN (
        SELECT lead_id, MAX(created_at) AS max_created
        FROM lead_followups
        GROUP BY lead_id
      ) f2 ON f1.lead_id = f2.lead_id AND f1.created_at = f2.max_created
    ) lf ON lf.lead_id = l.id
    WHERE l.next_follow_up_date IS NOT NULL
      AND l.is_deleted = 0
      AND (l.assigned_to = ? OR (u.manager_id = ? AND u.role_id=3 AND u.is_deleted=0) OR ${managerVisibility.metaLead("l")})
    ORDER BY l.next_follow_up_date ASC
    `,
    [managerId, managerId]
  );

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return rows.map((r) => {
    const closed = ['Won', 'Lost', 'Invalid', 'Not Interested'].includes(r.lead_status);
    const dueDate = new Date(r.next_follow_up_date);
    dueDate.setHours(0, 0, 0, 0);

    let status;
    if (closed) status = 'COMPLETED';
    else if (dueDate < today) status = 'OVERDUE';
    else status = 'PENDING';

    return {
      id: r.id,
      lead_code: r.lead_code,
      customer_name: r.customer_name,
      phone: r.phone,
      next_follow_up_date: r.next_follow_up_date,
      lead_status: r.lead_status,
      assigned_to: r.assigned_to,
      assigned_to_name: r.assigned_to_name || 'Unassigned',
      latest_remark: r.latest_remark || null,
      latest_type: r.latest_type || null,
      latest_followup_at: r.latest_followup_at || null,
      status,
    };
  });
};

// ======================================
// 4. Update Lead (full edit)
// ======================================
const updateLead = async (id, data, updatedBy, db = defaultDb) => {
  await require('../services/leadActivityTimeline').ensure(db);
  await ensureLeadEventColumns(db);
  // Duplicate-phone leases return themselves; their caller owns commit and rollback.
  if (db.getConnection && db.isTransactionLease !== true) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const result = await updateLead(id, data, updatedBy, connection);
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally { connection.release(); }
  }
  const {
    customer_name,
    mobile_number,
    alternate_number,
    email,
    dob,
    anniversary_date,
    address,
    city,
    state,
    pincode,
    solar_requirement,
    interest_status,
    required_kw,
    remark,
    lead_source,
    priority,
    next_follow_up_date,
    site_visit_date,
    quotation_amount,
    assigned_to,
    status: newStatus,
  } = data;

  // Current lead details nikal lo (assignment + current status)
  const [currentRows] = await db.query(
    `SELECT * FROM leads WHERE id=? AND is_deleted=0 FOR UPDATE`,
    [id]
  );
  const previousAssignedTo = currentRows[0]?.assigned_to ?? null;
  const previousAssignedBy = currentRows[0]?.assigned_by ?? null;
  const oldStatus = currentRows[0]?.status || 'New Lead';
  const stateRules = require('../services/leadStateSummary');
  const effectiveStatus = stateRules.canonical(newStatus || oldStatus);
  const statusChanged = effectiveStatus !== stateRules.canonical(oldStatus);
  const statusReason = String(data.reason || '').trim();
  if (statusReason.length > 4000) throw Object.assign(new Error('Reason must be 4,000 characters or less.'), { status: 400 });
  if (statusChanged) {
    const lead = currentRows[0];
    if (!lead) throw Object.assign(new Error('Lead not found.'), { status: 404 });
    const summary = (await stateRules.load(db, [lead])).get(Number(id));
    const fail = message => { throw Object.assign(new Error(message), { status: 409 }); };
    if (summary.status === 'Won') fail('A won lead must be managed through its customer and project workspace.');
    if (summary.next_survey?.status === 'scheduled' && ['On Hold','Lost','Invalid'].includes(effectiveStatus)) fail('Cancel the scheduled survey before closing or holding this lead.');
    await stateRules.validateChange(db, lead, effectiveStatus, statusReason);
    if (effectiveStatus === 'Quotation Sent' && !summary.linked_quotation) fail('Send a quotation before using Quotation Sent.');
    if (effectiveStatus === 'On Hold') {
      const revisit = stateRules.localAt(data.next_follow_up_date, data.next_follow_up_time);
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(data.next_follow_up_time || '')) || !revisit || new Date(revisit).getTime() <= Date.now()) fail('On Hold requires a future revisit date and exact time.');
    }
  }

  const newAssignedTo = assigned_to || null;
  const assignmentChanged = String(previousAssignedTo || '') !== String(newAssignedTo || '');
  const newAssignedBy = assignmentChanged && newAssignedTo ? updatedBy : previousAssignedBy;

  let closedAt = null;
  if (
    ['Won', 'Lost', 'Invalid', 'Not Interested']
      .map((s) => s.toLowerCase())
      .includes(String(effectiveStatus).toLowerCase())
  ) {
    closedAt = new Date();
  }

  const [result] = await db.query(
    `
    UPDATE leads SET
      customer_name=?, mobile_number=?, alternate_number=?, email=?, dob=?, anniversary_date=?, address=?,
      city=?, state=?, pincode=?, solar_requirement=?, interest_status=?,
      required_kw=?, remark=?, lead_source=?, priority=?, next_follow_up_date=?, next_action=?, next_follow_up_time=?,
      site_visit_date=?, quotation_amount=?, assigned_to=?, assigned_by=?,
      status = COALESCE(?, status),
      closed_at = CASE WHEN ? THEN ? ELSE closed_at END
    WHERE id=? AND is_deleted=0
    `,
    [
      customer_name,
      mobile_number,
      alternate_number || null,
      email || null,
      dob || null,
      anniversary_date || null,
      address || null,
      city || null,
      state || null,
      pincode || null,
      solar_requirement,
      interest_status,
      required_kw || null,
      remark || null,
      lead_source,
      priority,
      next_follow_up_date || null,
      data.next_action === undefined
        ? currentRows[0]?.next_action || null
        : data.next_action || null,
      data.next_follow_up_time === undefined
        ? currentRows[0]?.next_follow_up_time || null
        : data.next_follow_up_time || null,
      site_visit_date || null,
      quotation_amount || null,
      newAssignedTo,
      newAssignedBy,
      newStatus ? effectiveStatus : null,
      statusChanged,
      closedAt,
      id,
    ]
  );

  // Assignment genuinely badla ho to history + proper activity-log entry banao
  if (assignmentChanged && newAssignedTo) {
    await db.query(
      `INSERT INTO lead_assignments (lead_id, assigned_to, assigned_by) VALUES (?, ?, ?)`,
      [id, newAssignedTo, updatedBy]
    );

    await db.query(
      `INSERT INTO lead_activity_logs (lead_id, action_type, old_value, new_value, performed_by)
       VALUES (?, ?, ?, ?, ?)`,
      [
        id,
        previousAssignedTo ? 'Lead Reassigned' : 'Lead Assigned',
        previousAssignedTo ? String(previousAssignedTo) : null,
        String(newAssignedTo),
        updatedBy,
      ]
    );
  }

  // Status badla ho to log karo
  if (statusChanged) {
    const isWon = effectiveStatus === 'Won';
    const actionType =
      isWon ? 'Lead Won' : effectiveStatus === 'Lost' ? 'Lead Lost' : effectiveStatus === 'On Hold' ? 'On Hold' : 'Status Changed';
    await require('../services/leadActivityTimeline').record(db, {
      leadId: id, eventType: actionType, oldValue: stateRules.canonical(oldStatus), newValue: effectiveStatus,
      actorId: updatedBy, text: '', metadata: { reason: statusReason || null },
    });
  }

  await db.query(
    `INSERT INTO crm_lead_activity_audit (lead_id,event_type,actor_id) VALUES (?, 'Lead Updated', ?)`,
    [id, updatedBy]
  );

  // 🎯 AUTO-CREATE CUSTOMER IF STATUS IS WON:
  if (!db.deferCustomerLink && String(effectiveStatus).toLowerCase() === 'won') {
    try {
      const customerModel = require('./customerModel');
      await customerModel.createOrLinkCustomerFromLead(id, updatedBy, db);
    } catch (custErr) {
      console.error('[updateLead] Auto customer creation on Won error:', custErr);
    }
  }

  // 🎯 SAVE/UPDATE DYNAMIC CUSTOM FIELDS
  if (data.custom_fields && typeof data.custom_fields === 'object') {
    for (const [fieldId, val] of Object.entries(data.custom_fields)) {
      try {
        await db.query(`DELETE FROM lead_custom_values WHERE lead_id = ? AND field_id = ?`, [
          id,
          Number(fieldId),
        ]);
        if (val !== null && val !== undefined && String(val).trim() !== '') {
          await db.query(
            `INSERT INTO lead_custom_values (lead_id, field_id, value) VALUES (?, ?, ?)`,
            [id, Number(fieldId), String(val).trim()]
          );
        }
      } catch (cfErr) {
        console.error('[updateLead] Error updating custom field:', cfErr.message);
      }
    }
  }

  return result;
};

// ======================================
// 5. Update Status (Pipeline Step)
// ======================================
const updateLeadStatus = async (id, payload, performedBy, db = defaultDb) => {
  const { status: newStatus, remark, quotation_amount, site_visit_date } = payload;

  const [leadRows] = await db.query(`SELECT status FROM leads WHERE id=? AND is_deleted=0`, [id]);
  const oldStatus = leadRows[0]?.status || 'Unknown';

  let closedAt = null;
  if (
    ['Won', 'Lost', 'Invalid', 'Not Interested']
      .map((s) => s.toLowerCase())
      .includes(String(newStatus).toLowerCase())
  ) {
    closedAt = new Date();
  }

  const [result] = await db.query(
    `
    UPDATE leads
    SET status=?,
        closed_at = COALESCE(?, closed_at),
        quotation_amount = COALESCE(?, quotation_amount),
        site_visit_date = COALESCE(?, site_visit_date)
    WHERE id=? AND is_deleted=0
    `,
    [newStatus, closedAt, quotation_amount ?? null, site_visit_date ?? null, id]
  );

  const isWon = String(newStatus).toLowerCase() === 'won';
  let actionType = 'Status Changed';
  if (isWon) actionType = 'Lead Won';
  else if (String(newStatus).toLowerCase() === 'lost') actionType = 'Lead Lost';
  else if (newStatus === 'On Hold') actionType = 'On Hold';
  else if (String(newStatus).toLowerCase() === 'quotation sent' && quotation_amount)
    actionType = 'Quotation Sent';
  else if (String(newStatus).toLowerCase() === 'site visit scheduled' && site_visit_date)
    actionType = 'Site Visit Scheduled';

  await db.query(
    `INSERT INTO lead_activity_logs (lead_id, action_type, old_value, new_value, remark, performed_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      id,
      actionType,
      oldStatus,
      newStatus,
      remark || `Status changed from ${oldStatus} to ${newStatus}`,
      performedBy,
    ]
  );

  // 🎯 AUTO-CREATE CUSTOMER ON WON:
  if (isWon) {
    try {
      const customerModel = require('./customerModel');
      await customerModel.createOrLinkCustomerFromLead(id, performedBy, db);
    } catch (custErr) {
      console.error('[updateLeadStatus] Auto customer creation on Won error:', custErr);
    }
  }

  return result;
};

// ======================================
// 6. Assign / Reassign Lead
// ======================================
const assignLead = async (id, assignedTo, assignedBy, db = defaultDb, reason = '') => {
  const [currentRows] = await db.query(
    `SELECT assigned_to, (SELECT full_name FROM users WHERE id=leads.assigned_to) AS previous_assigned_name FROM leads WHERE id=? AND is_deleted=0`,
    [id]
  );
  const previousAssignedTo = currentRows[0]?.assigned_to;
  const isReassignment = Boolean(previousAssignedTo);

  const [result] = await db.query(
    `UPDATE leads SET assigned_to=?, assigned_by=? WHERE id=? AND is_deleted=0`,
    [assignedTo, assignedBy, id]
  );

  await db.query(
    `INSERT INTO lead_assignments (lead_id, assigned_to, assigned_by) VALUES (?, ?, ?)`,
    [id, assignedTo, assignedBy]
  );

  const [[actor]] = await db.query('SELECT full_name FROM users WHERE id=? LIMIT 1', [assignedBy]);
  const [[assignee]] = await db.query('SELECT full_name FROM users WHERE id=? LIMIT 1', [assignedTo]);
  await db.query(
    `INSERT INTO lead_activity_logs (lead_id, action_type, old_value, new_value, performed_by, remark, metadata)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      isReassignment ? 'Lead Reassigned' : 'Lead Assigned',
      previousAssignedTo ? String(previousAssignedTo) : null,
      String(assignedTo),
      assignedBy,
      isReassignment ? `Assigned to ${assignee?.full_name || assignedTo} by ${actor?.full_name || assignedBy}` : `Assigned to ${assignee?.full_name || assignedTo} by ${actor?.full_name || assignedBy}`,
      JSON.stringify({ assigned_to_name: assignee?.full_name || '', assigned_by_name: actor?.full_name || '', previous_assigned_name: currentRows[0]?.previous_assigned_name || '', reason: String(reason || '').trim() || null }),
    ]
  );

  return result;
};

// ======================================
// 7. Add Follow-up Note
// ======================================
const addFollowup = async (leadId, data, createdBy, db = defaultDb) => {
  if (data.status_after_followup) {
    const [[leadStatus]] = await db.query('SELECT status FROM leads WHERE id=? AND is_deleted=0', [leadId]);
    const rules = require('../services/leadStateSummary');
    if (rules.canonical(data.status_after_followup) !== rules.canonical(leadStatus?.status)) {
      throw Object.assign(new Error('Log the call separately. Use Change status to change the pipeline stage.'), { status: 409 });
    }
  }
  const note=String(data.note || '');
  const { followup_type, status_after_followup, follow_up_date, next_follow_up_date } = data;
  if(!['Call','Phone Call','WhatsApp','Meeting','Site Visit','Site visit','Note','Manual Remark'].includes(followup_type||'Call'))throw Object.assign(new Error('Choose a supported activity mode.'),{status:400});
  require('../services/activityV2').validate({eventType:followup_type||'Call',text:note,metadata:data});
  const effectiveFollowupDate = follow_up_date || next_follow_up_date || null;
  const activityTimeline = require('../services/leadActivityTimeline');
  if (db.getConnection) await activityTimeline.ensure(db);

  await require('../services/leadActivityEvents').prepare(db);
  const [result] = await db.query(
    `INSERT INTO lead_followups (lead_id, note, followup_type, status_after_followup, follow_up_date, created_by, next_action, next_follow_up_time)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      leadId,
      note,
      followup_type || 'Call',
      status_after_followup || null,
      effectiveFollowupDate,
      createdBy,
      data.next_action || null,
      data.next_follow_up_time || null,
    ]
  );

  if (data.call_outcome) await db.query('UPDATE lead_followups SET call_outcome=? WHERE id=?',[data.call_outcome,result.insertId]);

  let updates = ['remark=?'];
  let queryParams = [note];
  if (status_after_followup) {
    updates.push('status=?');
    queryParams.push(status_after_followup);
  }
  if (effectiveFollowupDate) {
    updates.push('next_follow_up_date=?');
    queryParams.push(effectiveFollowupDate);
  }
  if (data.next_follow_up_time) { updates.push('next_follow_up_time=?'); queryParams.push(data.next_follow_up_time); }
  if (data.next_action) { updates.push('next_action=?'); queryParams.push(data.next_action); }
  updates.push('updated_at=CURRENT_TIMESTAMP');
  queryParams.push(leadId);
  await db.query(`UPDATE leads SET ${updates.join(', ')} WHERE id=?`, queryParams);

  await db.query(
    `INSERT INTO lead_activity_logs (lead_id, action_type, new_value, remark, performed_by, visibility, metadata, editable_until)
     VALUES (?, 'Follow-up Added', ?, ?, ?, ?, ?, NULL)`,
     [leadId, followup_type || 'Call', String(note || ''), createdBy,
      data.visibility === 'internal' ? 'internal' : 'all', JSON.stringify({ followup_type: followup_type || 'Call', call_outcome: data.call_outcome || null, next_action: data.next_action || null, next_follow_up_date: effectiveFollowupDate, next_follow_up_time: data.next_follow_up_time || null, status_from: data.status_from || null, status_to: data.status_to || null })]
  );

  return result;
};

// ======================================
// 8. Get Follow-ups Timeline
// ======================================
const getFollowups = async (leadId, db = defaultDb) => {
  const [rows] = await db.query(
    `SELECT f.*, u.full_name AS created_by_name
     FROM lead_followups f LEFT JOIN users u ON f.created_by = u.id
     WHERE f.lead_id = ? ORDER BY f.id DESC, f.created_at DESC`,
    [leadId]
  );
  return rows;
};

// ======================================
// 9. Get Activity Logs
// ======================================
const getActivityLogs = async (leadId, db = defaultDb) => {
  const [rows] = await db.query(
    `SELECT l.*, u.full_name AS performed_by_name
     FROM lead_activity_logs l LEFT JOIN users u ON l.performed_by = u.id
     WHERE l.lead_id = ? ORDER BY l.created_at DESC`,
    [leadId]
  );
  return rows;
};

// ======================================
// 10. Soft Delete Lead
// ======================================
const deleteLead = async (id, deletedBy, db = defaultDb) => {
  const [result] = await db.query(`UPDATE leads SET is_deleted=1 WHERE id=?`, [id]);
  await db.query(
    `INSERT INTO lead_activity_logs (lead_id, action_type, remark, performed_by)
     VALUES (?, 'Lead Deleted', 'Lead soft deleted', ?)`,
    [id, deletedBy]
  );
  return result;
};

// ======================================
// 10.1 Bulk Soft Delete Leads
// ======================================
const bulkDeleteLeads = async (ids, deletedBy, db = defaultDb) => {
  if (!Array.isArray(ids) || ids.length === 0) return { affectedRows: 0 };
  const [result] = await db.query(`UPDATE leads SET is_deleted=1 WHERE id IN (?)`, [ids]);
  for (const id of ids) {
    try {
      await db.query(
        `INSERT INTO lead_activity_logs (lead_id, action_type, remark, performed_by)
         VALUES (?, 'Lead Deleted', 'Lead bulk soft deleted', ?)`,
        [id, deletedBy]
      );
    } catch (e) {}
  }
  return result;
};

// ======================================
// 11. Bulk Reassign (Offboarding case)
// Transaction-safe: sab ya kuch nahi, half-reassigned state kabhi nahi banega
// ======================================
const bulkReassignLeads = async (fromUserId, toUserId, performedBy, db = defaultDb) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // Sirf OPEN leads move hongi — Won/Lost/Not Interested waisi hi rahengi
    const [openLeads] = await connection.query(
      `SELECT id FROM leads
       WHERE assigned_to = ? AND is_deleted = 0
         AND status NOT IN ('Won','Lost','Invalid','Not Interested')`,
      [fromUserId]
    );

    for (const lead of openLeads) {
      await connection.query(`UPDATE leads SET assigned_to=?, assigned_by=? WHERE id=?`, [
        toUserId,
        performedBy,
        lead.id,
      ]);
      await connection.query(
        `INSERT INTO lead_assignments (lead_id, assigned_to, assigned_by) VALUES (?, ?, ?)`,
        [lead.id, toUserId, performedBy]
      );
      await connection.query(
        `INSERT INTO lead_activity_logs (lead_id, action_type, old_value, new_value, remark, performed_by)
         VALUES (?, 'Lead Reassigned', ?, ?, 'Bulk reassignment (offboarding)', ?)`,
        [lead.id, String(fromUserId), String(toUserId), performedBy]
      );
    }

    await connection.commit();
    return { reassignedCount: openLeads.length };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
};

// ======================================
// 12. Bulk Import Leads (CSV/Excel Upload)
// Best-effort insert — jo row valid hai save ho jayegi,
// jo fail ho uska reason wapas aayega, sab-ya-kuch-nahi nahi hai
// ======================================
const bulkImportLeads = async (rows, createdBy, db = defaultDb) => {
  const results = { imported: 0, failed: 0, errors: [] };

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    try {
      const {
        customer_name,
        mobile_number,
        alternate_number,
        email,
        address,
        city,
        state,
        pincode,
        solar_requirement,
        interest_status,
        required_kw,
        lead_source,
        priority,
        remark,
      } = row;

      // Basic validation (defense-in-depth, frontend bhi check karega)
      if (!customer_name || !String(customer_name).trim()) {
        throw new Error('Customer name is required');
      }
      if (!mobile_number || !/^\d{10}$/.test(String(mobile_number).trim())) {
        throw new Error('Invalid or missing 10-digit mobile number');
      }

      const [result] = await db.query(
        `
        INSERT INTO leads (
          lead_code, customer_name, mobile_number, alternate_number, email,
          address, city, state, pincode, solar_requirement, interest_status,
          required_kw, remark, lead_source, priority, status, created_by, assigned_to, assigned_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New Lead', ?, ?, ?)
        `,
        [
          '',
          String(customer_name).trim(),
          String(mobile_number).trim(),
          alternate_number || null,
          email || null,
          address || null,
          city || null,
          state || null,
          pincode || null,
          solar_requirement || 'Residential',
          interest_status || 'Pending',
          required_kw || null,
          remark || null,
          lead_source || 'Other',
          priority || 'Medium',
          createdBy,
          row.assigned_to || null,
          row.assigned_to ? createdBy : null,
        ]
      );

      const leadId = result.insertId;
      const leadCode = `LD${String(leadId).padStart(6, '0')}`;
      await db.query(`UPDATE leads SET lead_code=? WHERE id=?`, [leadCode, leadId]);

      await db.query(
        `INSERT INTO lead_activity_logs (lead_id, action_type, new_value, remark, performed_by)
         VALUES (?, 'Lead Created', ?, 'Imported via bulk upload', ?)`,
        [leadId, leadCode, createdBy]
      );

      results.imported += 1;
    } catch (err) {
      results.failed += 1;
      results.errors.push({ row: i + 1, reason: err.message || 'Unknown error' });
    }
  }

  return results;
};

// ======================================
// 12. Date-Wise Follow-ups (Today, Overdue, Upcoming, Specific Date)
// ======================================
const getDateWiseFollowups = async (params, roleId, userId, db = defaultDb) => {
  await ensureLeadEventColumns(db);
  const {
    filter = 'today',
    date,
    search,
    status,
    priority,
    assigned_to,
    lead_source,
    page = 1,
    limit = 50,
  } = params;
  const offset = (Number(page) - 1) * Number(limit);

  let whereConditions = ['l.is_deleted = 0'];
  let queryParams = [];

  const role = Number(roleId);
  if (role === ROLE_SALES) {
    whereConditions.push('l.assigned_to = ?');
    queryParams.push(userId);
  } else if (role === ROLE_MANAGER) {
    whereConditions.push(
      `(l.assigned_to = ? OR l.assigned_to IN (SELECT id FROM users WHERE manager_id = ? AND role_id=3 AND is_deleted=0) OR ${managerVisibility.metaLead("l")})`
    );
    queryParams.push(userId, userId);
  } else if (role !== ROLE_SUPER_ADMIN) {
    whereConditions.push('1 = 0');
  }

  const targetDate = date || new Date().toISOString().slice(0, 10);

  if (filter === 'today') {
    whereConditions.push(
      `(DATE(l.next_follow_up_date) = ? OR DATE(l.next_follow_up_date) = CURDATE())`
    );
    queryParams.push(targetDate);
  } else if (filter === 'overdue') {
    whereConditions.push(
      `l.next_follow_up_date IS NOT NULL AND DATE(l.next_follow_up_date) < ? AND l.status NOT IN ('Won', 'Lost', 'Invalid', 'Not Interested')`
    );
    queryParams.push(targetDate);
  } else if (filter === 'upcoming') {
    whereConditions.push(`l.next_follow_up_date IS NOT NULL AND DATE(l.next_follow_up_date) > ?`);
    queryParams.push(targetDate);
  } else if (filter === 'date' && date) {
    whereConditions.push(`DATE(l.next_follow_up_date) = ?`);
    queryParams.push(date);
  } else if (filter === 'not_set') {
    whereConditions.push(
      `l.next_follow_up_date IS NULL AND l.status NOT IN ('Won', 'Lost', 'Invalid', 'Not Interested')`
    );
  } else if (filter === 'all') {
    whereConditions.push("l.status NOT IN ('Won', 'Lost', 'Invalid', 'Not Interested')");
  }

  if (status) {
    whereConditions.push('l.status = ?');
    queryParams.push(status);
  }
  if (priority) {
    whereConditions.push('l.priority = ?');
    queryParams.push(priority);
  }
  if (assigned_to) {
    whereConditions.push('l.assigned_to = ?');
    queryParams.push(assigned_to);
  }
  if (lead_source) {
    if (String(lead_source).trim().toLowerCase() === 'meta ads') {
      whereConditions.push(managerVisibility.metaLead('l'));
    } else {
      whereConditions.push('l.lead_source = ?');
      queryParams.push(lead_source);
    }
  }

  if (search && search.trim()) {
    whereConditions.push(
      '(l.customer_name LIKE ? OR l.mobile_number LIKE ? OR l.email LIKE ? OR l.lead_code LIKE ? OR l.city LIKE ?)'
    );
    const searchTerm = `%${search.trim()}%`;
    queryParams.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
  }

  const whereClause = `WHERE ${whereConditions.join(' AND ')}`;

  const [countRows] = await db.query(
    `SELECT COUNT(*) AS total
     FROM leads l
     LEFT JOIN users u_assignee ON l.assigned_to = u_assignee.id
     ${whereClause}`,
    queryParams
  );
  const total = countRows[0]?.total || 0;

  const [rows] = await db.query(
    `
    SELECT 
      l.*,
      COALESCE(latest_lf.note, l.remark) AS remark,
      l.remark AS initial_remark,
      latest_lf.note AS latest_followup_note,
      latest_lf.created_at AS latest_followup_at,
      latest_lf.followup_type AS latest_followup_type,
      u_lf.full_name AS latest_followup_by_name,
      COALESCE(lf_count.total_followups, 0) AS total_followups,
      u_assignee.full_name AS assigned_to_name,
      u_assigner.full_name AS assigned_by_name,
      u_creator.full_name AS created_by_name,
      CASE
        WHEN DATE(l.next_follow_up_date) < CURDATE() THEN 'OVERDUE'
        WHEN DATE(l.next_follow_up_date) = CURDATE() THEN 'TODAY'
        ELSE 'UPCOMING'
      END AS follow_up_status
    FROM leads l
    LEFT JOIN users u_assignee ON l.assigned_to = u_assignee.id
    LEFT JOIN users u_assigner ON l.assigned_by = u_assigner.id
    LEFT JOIN users u_creator ON l.created_by = u_creator.id
    LEFT JOIN (
      SELECT lf1.lead_id, lf1.note, lf1.created_at, lf1.followup_type, lf1.created_by, lf1.follow_up_date
      FROM lead_followups lf1
      INNER JOIN (
        SELECT lead_id, MAX(id) AS max_id
        FROM lead_followups
        GROUP BY lead_id
      ) lf2 ON lf1.id = lf2.max_id
    ) latest_lf ON latest_lf.lead_id = l.id
    LEFT JOIN users u_lf ON latest_lf.created_by = u_lf.id
    LEFT JOIN (
      SELECT lead_id, COUNT(*) AS total_followups
      FROM lead_followups
      GROUP BY lead_id
    ) lf_count ON lf_count.lead_id = l.id
    ${whereClause}
    ORDER BY 
      CASE 
        WHEN DATE(l.next_follow_up_date) = CURDATE() THEN 0 
        WHEN DATE(l.created_at) = CURDATE() THEN 1 
        ELSE 2 
      END,
      l.next_follow_up_date ASC,
      l.priority = 'High' DESC,
      l.id DESC
    LIMIT ? OFFSET ?
    `,
    [...queryParams, Number(limit), Number(offset)]
  );

  return { total, page: Number(page), limit: Number(limit), data: rows };
};

// ======================================
// 13. Birthdays & Anniversary Events
// ======================================
const getBirthdayEvents = async (params, roleId, userId, db = defaultDb) => {
  await ensureLeadEventColumns(db);
  const { filter = 'today', month, search, page = 1, limit = 50 } = params;
  const offset = (Number(page) - 1) * Number(limit);

  let whereConditions = [
    'l.is_deleted = 0',
    '(l.dob IS NOT NULL OR l.anniversary_date IS NOT NULL)',
  ];
  let queryParams = [];

  const role = Number(roleId);
  if (role === ROLE_SALES) {
    whereConditions.push('l.assigned_to = ?');
    queryParams.push(userId);
  } else if (role === ROLE_MANAGER) {
    whereConditions.push(
      `(l.assigned_to = ? OR (u_assignee.manager_id = ? AND u_assignee.role_id=3 AND u_assignee.is_deleted=0) OR ${managerVisibility.metaLead("l")})`
    );
    queryParams.push(userId, userId);
  }

  if (filter === 'today') {
    whereConditions.push(`(
      (MONTH(l.dob) = MONTH(CURDATE()) AND DAY(l.dob) = DAY(CURDATE()))
      OR
      (MONTH(l.anniversary_date) = MONTH(CURDATE()) AND DAY(l.anniversary_date) = DAY(CURDATE()))
    )`);
  } else if (filter === 'this_week') {
    whereConditions.push(`(
      (WEEK(l.dob, 1) = WEEK(CURDATE(), 1))
      OR
      (WEEK(l.anniversary_date, 1) = WEEK(CURDATE(), 1))
    )`);
  } else if (filter === 'this_month') {
    whereConditions.push(`(
      (MONTH(l.dob) = MONTH(CURDATE()))
      OR
      (MONTH(l.anniversary_date) = MONTH(CURDATE()))
    )`);
  } else if (filter === 'month' && month) {
    whereConditions.push(`(
      (MONTH(l.dob) = ?) OR (MONTH(l.anniversary_date) = ?)
    )`);
    queryParams.push(Number(month), Number(month));
  }

  if (search && search.trim()) {
    whereConditions.push(
      '(l.customer_name LIKE ? OR l.mobile_number LIKE ? OR l.email LIKE ? OR l.lead_code LIKE ?)'
    );
    const searchTerm = `%${search.trim()}%`;
    queryParams.push(searchTerm, searchTerm, searchTerm, searchTerm);
  }

  const whereClause = `WHERE ${whereConditions.join(' AND ')}`;

  const [countRows] = await db.query(
    `SELECT COUNT(*) AS total
     FROM leads l
     LEFT JOIN users u_assignee ON l.assigned_to = u_assignee.id
     ${whereClause}`,
    queryParams
  );
  const total = countRows[0]?.total || 0;

  const [rows] = await db.query(
    `
    SELECT 
      l.id, l.lead_code, l.customer_name, l.mobile_number, l.email, l.city, l.state,
      l.dob, l.anniversary_date, l.status, l.solar_requirement, l.assigned_to,
      u_assignee.full_name AS assigned_to_name,
      CASE 
        WHEN MONTH(l.dob) = MONTH(CURDATE()) AND DAY(l.dob) = DAY(CURDATE()) THEN 1 
        ELSE 0 
      END AS is_birthday_today,
      CASE 
        WHEN MONTH(l.anniversary_date) = MONTH(CURDATE()) AND DAY(l.anniversary_date) = DAY(CURDATE()) THEN 1 
        ELSE 0 
      END AS is_anniversary_today
    FROM leads l
    LEFT JOIN users u_assignee ON l.assigned_to = u_assignee.id
    ${whereClause}
    ORDER BY is_birthday_today DESC, is_anniversary_today DESC, DAY(l.dob) ASC
    LIMIT ? OFFSET ?
    `,
    [...queryParams, Number(limit), Number(offset)]
  );

  return { total, page: Number(page), limit: Number(limit), data: rows };
};

module.exports = {
  ensureLeadEventColumns,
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
  ensureLeadEventColumns,
};
