const quotationGovernance = require("../services/quotationGovernance");
const equipmentService = require('../services/quotationEquipment');
const bomService = require('../services/quotationBom');
const gstPolicy = require("../services/quotationGstPolicy");
const { solarTax } = require("../utils/solarTax");
const ensureTaxColumns = require("../utils/ensureTaxColumns");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const { db: defaultDb } = require("../config/db");

const ensuredQuotationItemDbs = new WeakSet();
const ensureQuotationItemsColumn = async (db) => {
  if (ensuredQuotationItemDbs.has(db)) return;
  const [columns] = await db.query("SHOW COLUMNS FROM quotations LIKE 'line_items_json'");
  if (!columns.length) {
    await db.query("ALTER TABLE quotations ADD COLUMN line_items_json LONGTEXT NULL AFTER notes");
  }
  ensuredQuotationItemDbs.add(db);
};

// Helper function to generate unique quotation number
const generateQuotationNumber = async (db, gstApplicable = true) => {
  const year = new Date().getFullYear();
  const [rows] = await db.query(
    `SELECT quotation_number FROM quotations ORDER BY id DESC LIMIT 1`
  );
  let nextSeq = 1001;
  if (rows.length > 0 && rows[0].quotation_number) {
    const parts = rows[0].quotation_number.split("-");
    const lastNum = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(lastNum)) nextSeq = lastNum + 1;
  }
  return `${gstApplicable ? 'QUO' : 'NGQ'}-${year}-${nextSeq}`;
};

// ============================================================
// 1. CREATE QUOTATION
// POST /api/quotations
// ============================================================
const createQuotation = async (req, res) => {
  try {
    if (req.body.gst_mode && !["solar_composite", "itemised", "none"].includes(req.body.gst_mode)) return res.status(400).json({ success: false, message: "Invalid GST mode" });
    const db = req.db || defaultDb;
    await ensureTaxColumns(db, "quotations");
    const userId = req.user?.id || null;
    const paymentSchedule = req.body.payment_schedule === undefined ? [] : require('../services/quotationPaymentSchedule').validate(req.body.payment_schedule);

    let {
      lead_id,
      calculation_id,
      customer_name,
      customer_email,
      customer_phone,
      customer_address,
      city,
      state,
      pincode,
      system_capacity_kw,
      system_type = "On-Grid",
      panel_brand = null,
      panel_type = null,
      panel_count,
      inverter_brand = null,
      inverter_capacity_kw,
      structure_type = null,
      battery_capacity_ah = null,
      base_price = 0,
      structure_installation_cost = 0,
      gst_rate = 13.80,
      discount_amount = 0,
      subsidy_amount = 0,
      annual_generation_kwh = 0,
      annual_savings = 0,
      payback_years = 0,
      twenty_five_year_savings = 0,
      valid_until = null,
      terms_and_conditions = null,
      notes = null,
      line_items = null,
    } = req.body;

    if (!customer_name || !customer_phone || !system_capacity_kw) {
      return res.status(400).json({
        success: false,
        message: "Customer name, phone, and system capacity are required.",
      });
    }

    const policy = await gstPolicy.resolve(db, req.body, null, req.user);
    const gstApplicable = policy.gst_applicable;
    const quotationNumber = await generateQuotationNumber(db, gstApplicable);
    const publicToken = crypto.randomBytes(24).toString("hex");
    const { gstMode, quotationItems, tax, gstAmount, totalAmount, effectiveGstRate,
      persistedBasePrice, persistedStructureCost, persistedDiscount, numSubsidy,
      netPayableAmount } = gstPolicy.calculate(req.body, null, policy);
    const initialStatus = req.body.status === 'Draft' ? 'Draft' : 'Sent';
    const solarEstimate = await require('../services/solar/quotationEstimate').estimate(db, req.body, totalAmount, numSubsidy);
    ({annual_generation_kwh,annual_savings,payback_years,twenty_five_year_savings} = solarEstimate);


    const equipment = equipmentService.confirm(equipmentService.normalise(req.body), req.body);
    Object.assign(equipment, bomService.prepare(req.body, null, equipment));
    equipment.pricing_scope_json = await require('../services/quotationPricingScope').snapshot(db, equipment, { persistedBasePrice, persistedStructureCost, persistedDiscount, gstAmount, totalAmount, gstApplicable }, req.body);
    equipment.pricing_scope_json = JSON.stringify({...JSON.parse(equipment.pricing_scope_json), solar_estimate:solarEstimate.snapshot});
    const calculatedPanelCount = equipment.panel_count;
    const calculatedInverterKw = equipment.inverter_capacity_kw;

    if (quotationItems) await ensureQuotationItemsColumn(db);
    const sql = `
      INSERT INTO quotations (
        quotation_number, public_token, lead_id, calculation_id,
        customer_name, customer_email, customer_phone, customer_address, city, state, pincode,
        system_capacity_kw, system_type, panel_brand, panel_type, panel_count,
        inverter_brand, inverter_capacity_kw, structure_type, battery_capacity_ah,
        base_price, structure_installation_cost, gst_rate, gst_amount, discount_amount,
        total_amount, subsidy_amount, net_payable_amount,
        annual_generation_kwh, annual_savings, payback_years, twenty_five_year_savings,
        status, valid_until, terms_and_conditions, notes, created_by, gst_mode, gst_summary_json, gst_applicable, gst_off_reason, document_type, payment_schedule_json${quotationItems ? ", line_items_json" : ""}
      ) VALUES (${Array(43 + (quotationItems ? 1 : 0)).fill('?').join(',')})
    `;

    const values = [
      quotationNumber,
      publicToken,
      lead_id || null,
      calculation_id || null,
      customer_name,
      customer_email || null,
      customer_phone,
      customer_address || null,
      city || null,
      state || null,
      pincode || null,
      system_capacity_kw,
      system_type,
      panel_brand,
      panel_type,
      calculatedPanelCount,
      inverter_brand,
      calculatedInverterKw,
      structure_type,
      battery_capacity_ah || null,
      persistedBasePrice,
      persistedStructureCost,
      effectiveGstRate,
      gstAmount,
      persistedDiscount,
      totalAmount,
      numSubsidy,
      netPayableAmount,
      annual_generation_kwh,
      annual_savings,
      payback_years,
      twenty_five_year_savings,
      initialStatus,
      valid_until || null,
      terms_and_conditions || null,
      notes || null,
      userId,
    ];
    values.push(gstMode, JSON.stringify({ ...tax, gst: gstAmount, total: totalAmount }), gstApplicable ? 1 : 0, gstApplicable ? null : policy.gst_override_reason || 'Customer-type GST rule', gstApplicable ? 'Quotation' : 'Non-GST Quotation', JSON.stringify(paymentSchedule));
    if (quotationItems) values.push(JSON.stringify(quotationItems.items));

    const [result] = await db.query(sql, values);
    const quotationId = result.insertId;
    await equipmentService.save(db, quotationId, equipment);
    await gstPolicy.persist(db, quotationId, policy, null, req.user);

    // Update Lead if linked
    if (lead_id && initialStatus !== 'Draft') {
      await db.query(
        `UPDATE leads SET quotation_amount = ?, status = 'Quotation Sent', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [netPayableAmount, lead_id]
      );

      await require('../services/leadActivityEvents').enqueue(db,{key:'quotation:created:'+quotationId,leadId:lead_id,type:'Quotation Created',actorId:userId,text:`Quotation ${quotationNumber} generated.`,relatedType:'quotation',relatedId:quotationId,metadata:{quotation_number:quotationNumber}});
    }

    return res.status(201).json({
      success: true,
      message: "Quotation generated successfully",
      data: {
        id: quotationId,
        quotation_number: quotationNumber,
        public_token: publicToken,
        customer_name,
        customer_phone,
        customer_email,
        system_capacity_kw: Number(system_capacity_kw) || 0,
        system_type,
        total_amount: totalAmount,
        subsidy_amount: numSubsidy,
        net_payable_amount: netPayableAmount,
        public_url: `/quote/${publicToken}`,
      },
    });
  } catch (err) {
    console.error("createQuotation error:", err);
    return res.status(err.status || 500).json({
      success: false,
      message: err.status ? err.message : "Failed to generate quotation",
      error: err.message,
    });
  }
};

// ============================================================
// 2. GET ALL QUOTATIONS (CRM Admin/Manager/Sales)
// GET /api/quotations
// ============================================================
const getQuotations = async (req, res) => {
  try {
    const db = req.db || defaultDb;
    await ensureTaxColumns(db, "quotations");
    const { lead_id, search, status } = req.query;

    let sql = `
      SELECT q.*, l.lead_code, u.full_name AS created_by_name
      FROM quotations q
      LEFT JOIN leads l ON q.lead_id = l.id
      LEFT JOIN users u ON q.created_by = u.id
      WHERE 1=1
    `;
    const params = [];
    const roleId = Number(req.user?.role_id);
    const userId = req.user?.id;

    // Role-based scoping: Sales sees own quotations, Manager sees team's quotations, Admin sees all
    if (roleId === 3) { // Sales
      sql += ` AND (q.created_by = ? OR l.assigned_to = ?)`;
      params.push(userId, userId);
    } else if (roleId === 2) { // Manager
      sql += ` AND l.is_deleted=0 AND l.assigned_to IN (SELECT id FROM users WHERE manager_id=? AND role_id=3 AND is_deleted=0)`;
      params.push(userId);
    }

    if (lead_id) {
      sql += ` AND q.lead_id = ?`;
      params.push(lead_id);
    }

    if (status) {
      sql += ` AND q.status = ?`;
      params.push(status);
    }

    if (search) {
      sql += ` AND (q.quotation_number LIKE ? OR q.customer_name LIKE ? OR q.customer_phone LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    sql += ` ORDER BY q.created_at DESC LIMIT 100`;

    const [rows] = await db.query(sql, params);

    return res.json({
      success: true,
      data: rows,
    });
  } catch (err) {
    console.error("getQuotations error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch quotations",
      error: err.message,
    });
  }
};

// ============================================================
// 3. GET QUOTATION BY ID (CRM View)
// GET /api/quotations/:id
// ============================================================
const getQuotationById = async (req, res) => {
  try {
    const db = req.db || defaultDb;
    await ensureTaxColumns(db, "quotations");
    const { id } = req.params;

    const [rows] = await db.query(
      `SELECT q.*, l.lead_code FROM quotations q LEFT JOIN leads l ON q.lead_id = l.id WHERE q.id = ? LIMIT 1`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: "Quotation not found." });
    }

    return res.json({
      success: true,
      data: rows[0],
    });
  } catch (err) {
    console.error("getQuotationById error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch quotation details",
      error: err.message,
    });
  }
};

// ============================================================
// 4. GET PUBLIC QUOTATION BY TOKEN (Public Link /quote/:token)
// GET /api/public/quotations/:token
// ============================================================
const getPublicQuotation = async (req, res) => {
  try {
    const db = req.db || defaultDb;
    await ensureTaxColumns(db, "quotations");
    const { token } = req.params;

    // Support lookup by public_token OR numeric id OR quotation_number
    await quotationGovernance.ensure(db);
    let [rows] = await db.query(
      `SELECT * FROM quotations WHERE public_token = ? OR id = ? OR quotation_number = ? LIMIT 1`,
      [token, isNaN(token) ? 0 : parseInt(token, 10), token]
    );

    if (!rows.length) {
      const [archived] = await db.query("SELECT snapshot_json FROM quotation_revisions WHERE public_token=? LIMIT 1", [token]);
      if (archived[0]) rows = [{ ...JSON.parse(archived[0].snapshot_json), is_superseded: true }];
    }
    if (rows[0] && ["pending", "rejected"].includes(rows[0].discount_approval)) return res.status(409).json({success:false,message:"This quotation requires discount approval before it can be shared."});
    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Quotation not found or link has expired.",
      });
    }

    const quotation = rows[0];

    // Safely mark as viewed
    try {
      if (!quotation.is_superseded && !quotation.viewed_at) {
        await db.query(
          `UPDATE quotations SET viewed_at = NOW() WHERE id = ?`,
          [quotation.id]
        );
      }
    } catch (vErr) {
      console.warn("Could not update viewed_at:", vErr.message);
    }

    // Safely fetch company settings with SELECT *
    let companySettings = {
      company_name: "Solar CRM Partner",
      company_email: "support@solarcrm.com",
      company_phone: "+91 98765 43210",
    };
    try {
      const [settingsRows] = await db.query(`SELECT * FROM settings LIMIT 1`);
      if (settingsRows.length > 0) {
        companySettings = {
          ...companySettings,
          ...settingsRows[0],
        };
      }
    } catch (sErr) {
      console.warn("Could not fetch settings:", sErr.message);
    }

    return res.json({
      success: true,
      data: {
        quotation,
        company: companySettings,
      },
    });
  } catch (err) {
    console.error("getPublicQuotation error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to load public quotation",
      error: err.message,
    });
  }
};

// ============================================================
// 5. ACCEPT PUBLIC QUOTATION ONLINE
// POST /api/public/quotations/:token/accept
// ============================================================
const acceptPublicQuotation = async (req, res) => {
  try {
    const db = req.db || defaultDb;
    await ensureTaxColumns(db, "quotations");
    const { token } = req.params;
    const { customer_signature_name } = req.body;

    const [rows] = await db.query(
      `SELECT * FROM quotations WHERE public_token = ? OR id = ? OR quotation_number = ? LIMIT 1`,
      [token, isNaN(token) ? 0 : parseInt(token, 10), token]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: "Quotation not found." });
    }

    const quotation = rows[0];

    if (quotation.status === "Accepted") {
      return res.json({
        success: true,
        message: "Quotation has already been accepted.",
        data: quotation,
      });
    }

    await require('../services/leadActivityEvents').prepare(db);
    const sigName = customer_signature_name || quotation.customer_name;

    await db.query(
      `UPDATE quotations SET status = 'Accepted', accepted_at = NOW(), customer_signature_name = ? WHERE id = ?`,
      [sigName, quotation.id]
    );

    // If linked to a lead, update lead status to Won
    if (quotation.lead_id) {
      try {
        await db.query(
          `UPDATE leads SET status = 'Won', closed_at = NOW(), updated_at = NOW() WHERE id = ?`,
          [quotation.lead_id]
        );

        await db.query(
          `INSERT INTO lead_activity_logs (lead_id, action_type, new_value, remark) VALUES (?, 'Status Changed', 'Won', ?)`,
          [quotation.lead_id, `Quotation ${quotation.quotation_number} accepted online by ${sigName}`]
        );
      } catch (lErr) {
        console.warn("Lead status update warning:", lErr.message);
      }
    }

    if (quotation.lead_id) await require('../services/leadActivityEvents').enqueue(db,{key:'quotation:accepted:'+quotation.id,leadId:quotation.lead_id,type:'Quotation Accepted',text:`Quotation ${quotation.quotation_number} accepted through its public proposal.`,relatedType:'quotation',relatedId:quotation.id,oldValue:quotation.status,newValue:'Accepted'});
    return res.json({
      success: true,
      message: "Congratulations! Quotation has been accepted successfully.",
      data: {
        ...quotation,
        status: "Accepted",
        accepted_at: new Date(),
        customer_signature_name: sigName,
      },
    });
  } catch (err) {
    console.error("acceptPublicQuotation error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to accept quotation",
      error: err.message,
    });
  }
};

// ============================================================
// 6. UPDATE QUOTATION DETAILS & PRICING (CRM Admin/Manager)
// PUT /api/quotations/:id
// ============================================================
const updateQuotation = async (req, res) => {
  try {
    const db = req.db || defaultDb;
    const paymentSchedule = req.body.payment_schedule === undefined ? undefined : require('../services/quotationPaymentSchedule').validate(req.body.payment_schedule);
    await ensureTaxColumns(db, "quotations");
    const { id } = req.params;

    const [existingRows] = await db.query(`SELECT * FROM quotations WHERE id = ? LIMIT 1`, [id]);
    if (existingRows.length === 0) {
      return res.status(404).json({ success: false, message: "Quotation not found." });
    }

    const current = existingRows[0];
    const equipment = equipmentService.confirm(equipmentService.normalise(req.body, current), req.body, current);
    Object.assign(equipment, bomService.prepare(req.body, current, equipment));

    const policy = await gstPolicy.resolve(db, req.body, current, req.user);
    const gstApplicable = policy.gst_applicable;
    const { gstMode, quotationItems, tax, gstAmount, totalAmount, effectiveGstRate,
      persistedBasePrice, persistedStructureCost, persistedDiscount, numSubsidy,
      netPayableAmount, clearStoredItems } = gstPolicy.calculate(req.body, current, policy);
    equipment.pricing_scope_json = await require('../services/quotationPricingScope').snapshot(db, equipment, { persistedBasePrice, persistedStructureCost, persistedDiscount, gstAmount, totalAmount, gstApplicable }, { ...current, ...req.body });
    if (quotationItems || clearStoredItems) await ensureQuotationItemsColumn(db);

    const customer_name = req.body.customer_name ?? current.customer_name;
    const customer_email = req.body.customer_email ?? current.customer_email;
    const customer_phone = req.body.customer_phone ?? current.customer_phone;
    const customer_address = req.body.customer_address ?? current.customer_address;
    const city = req.body.city ?? current.city;
    const state = req.body.state ?? current.state;
    const pincode = req.body.pincode ?? current.pincode;

    const system_capacity_kw = req.body.system_capacity_kw ?? current.system_capacity_kw;
    const system_type = req.body.system_type ?? current.system_type;
    const { panel_brand, panel_type, panel_count, inverter_brand, inverter_capacity_kw, structure_type } = equipment;

    const status = req.body.status ?? current.status;
    const valid_until = req.body.valid_until ?? current.valid_until;
    const terms_and_conditions = req.body.terms_and_conditions ?? current.terms_and_conditions;
    const notes = req.body.notes ?? current.notes;

    const sql = `
      UPDATE quotations SET
        customer_name = ?, customer_email = ?, customer_phone = ?, customer_address = ?,
        city = ?, state = ?, pincode = ?, system_capacity_kw = ?, system_type = ?,
        panel_brand = ?, panel_type = ?, panel_count = ?, inverter_brand = ?,
        inverter_capacity_kw = ?, structure_type = ?, base_price = ?,
        structure_installation_cost = ?, gst_rate = ?, gst_amount = ?,
        discount_amount = ?, total_amount = ?, subsidy_amount = ?,
        net_payable_amount = ?, status = ?, valid_until = ?,
        terms_and_conditions = ?, notes = ?, gst_mode = ?, gst_summary_json = ?, gst_applicable = ?, gst_off_reason = ?, document_type = ?, payment_schedule_json = ?${quotationItems || clearStoredItems ? ", line_items_json = ?" : ""}, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `;

    const values = [
      customer_name, customer_email, customer_phone, customer_address,
      city, state, pincode, system_capacity_kw, system_type,
      panel_brand, panel_type, panel_count, inverter_brand,
      inverter_capacity_kw, structure_type, persistedBasePrice,
      persistedStructureCost, effectiveGstRate, gstAmount,
      persistedDiscount, totalAmount, numSubsidy,
      netPayableAmount, status, valid_until,
      terms_and_conditions, notes, gstMode, JSON.stringify({ ...tax, gst: gstAmount, total: totalAmount }), gstApplicable ? 1 : 0, gstApplicable ? null : policy.gst_override_reason || 'Customer-type GST rule', gstApplicable ? 'Quotation' : 'Non-GST Quotation', paymentSchedule === undefined ? current.payment_schedule_json || null : JSON.stringify(paymentSchedule), ...(quotationItems ? [JSON.stringify(quotationItems.items)] : clearStoredItems ? [null] : []), id
    ];

    await db.query(sql, values);
    await equipmentService.save(db, Number(id), equipment);
    await gstPolicy.persist(db, Number(id), policy, current, req.user);

    if (current.lead_id) await require('../services/leadActivityEvents').enqueue(db,{key:`quotation:revision:${id}:${Number(current.revision_number || 1)+1}`,leadId:current.lead_id,type:'Quotation Revised',actorId:req.user.id,text:`Quotation ${current.quotation_number} revised.`,relatedType:'quotation',relatedId:Number(id),oldValue:String(current.revision_number || 1),newValue:String(Number(current.revision_number || 1)+1)});
    return res.json({
      success: true,
      message: "Quotation updated successfully",
      data: { id: Number(id), net_payable_amount: netPayableAmount },
    });
  } catch (err) {
    console.error("updateQuotation error:", err);
    return res.status(err.status || 500).json({
      success: false,
      message: err.status ? err.message : "Failed to update quotation",
      error: err.message,
    });
  }
};

// ============================================================
// 7. DELETE QUOTATION (CRM Admin/Manager)
// DELETE /api/quotations/:id
// ============================================================
const deleteQuotation = async (req, res) => {
  try {
    const db = req.db || defaultDb;
    await ensureTaxColumns(db, "quotations");
    const { id } = req.params;

    const [existing] = await db.query(`SELECT * FROM quotations WHERE id = ? LIMIT 1`, [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: "Quotation not found." });
    }

    await db.query(`DELETE FROM quotations WHERE id = ?`, [id]);

    return res.json({
      success: true,
      message: "Quotation deleted successfully",
    });
  } catch (err) {
    console.error("deleteQuotation error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to delete quotation",
      error: err.message,
    });
  }
};

// ============================================================
// 7.1 BULK DELETE QUOTATIONS (CRM Admin/Manager)
// POST /api/quotations/bulk-delete
// ============================================================
const bulkDeleteQuotations = async (req, res) => {
  try {
    const db = req.db || defaultDb;
    await ensureTaxColumns(db, "quotations");
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: "Please provide an array of quotation IDs to delete." });
    }

    const [result] = await db.query(`DELETE FROM quotations WHERE id IN (?)`, [ids]);

    return res.json({
      success: true,
      message: `${result.affectedRows || ids.length} quotations deleted successfully.`,
      affectedRows: result.affectedRows,
    });
  } catch (err) {
    console.error("bulkDeleteQuotations error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to bulk delete quotations",
      error: err.message,
    });
  }
};

// ============================================================
// 8. DUPLICATE / CLONE QUOTATION
// POST /api/quotations/:id/duplicate
// ============================================================
const duplicateQuotation = async (req, res) => {
  try {
    const db = req.db || defaultDb;
    await ensureTaxColumns(db, "quotations");
    const { id } = req.params;
    const userId = req.user?.id || null;

    const [existing] = await db.query(`SELECT * FROM quotations WHERE id = ? LIMIT 1`, [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: "Quotation not found." });
    }

    const current = existing[0];
    const duplicateInput = { ...current, ...req.body, customer_type: req.body.customer_type || current.customer_type };
    delete duplicateInput.gst_applicable;
    if (!duplicateInput.customer_type && current.lead_id) {
      const [[lead]] = await db.query('SELECT solar_requirement FROM leads WHERE id=?', [current.lead_id]);
      duplicateInput.customer_type = lead?.solar_requirement;
    }
    const policy = await gstPolicy.resolve(db, duplicateInput, null, req.user);
    const pricing = gstPolicy.calculate(duplicateInput, current, policy);
    const newQuotationNumber = await generateQuotationNumber(db, policy.gst_applicable);
    const newPublicToken = crypto.randomBytes(24).toString("hex");
    const hasLineItems = Boolean(current.line_items_json);

    const sql = `
      INSERT INTO quotations (
        quotation_number, public_token, lead_id, calculation_id,
        customer_name, customer_email, customer_phone, customer_address, city, state, pincode,
        system_capacity_kw, system_type, panel_brand, panel_type, panel_count,
        inverter_brand, inverter_capacity_kw, structure_type, battery_capacity_ah,
        base_price, structure_installation_cost, gst_rate, gst_amount, discount_amount,
        total_amount, subsidy_amount, net_payable_amount,
        annual_generation_kwh, annual_savings, payback_years, twenty_five_year_savings,
        status, valid_until, terms_and_conditions, notes, created_by, gst_mode, gst_summary_json${hasLineItems ? ", line_items_json" : ""}
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?, ?, ?, ?, ?, ?${hasLineItems ? ", ?" : ""})
    `;

    const values = [
      newQuotationNumber,
      newPublicToken,
      current.lead_id,
      current.calculation_id,
      `${current.customer_name} (Copy)`,
      current.customer_email,
      current.customer_phone,
      current.customer_address,
      current.city,
      current.state,
      current.pincode,
      current.system_capacity_kw,
      current.system_type,
      current.panel_brand,
      current.panel_type,
      current.panel_count,
      current.inverter_brand,
      current.inverter_capacity_kw,
      current.structure_type,
      current.battery_capacity_ah,
      current.base_price,
      current.structure_installation_cost,
      current.gst_rate,
      current.gst_amount,
      current.discount_amount,
      current.total_amount,
      current.subsidy_amount,
      current.net_payable_amount,
      current.annual_generation_kwh,
      current.annual_savings,
      current.payback_years,
      current.twenty_five_year_savings,
      current.valid_until,
      current.terms_and_conditions,
      current.notes,
      userId || current.created_by,
    ];
    values.push(current.gst_mode || null, current.gst_summary_json || null);
    if (hasLineItems) values.push(current.line_items_json);

    const [result] = await db.query(sql, values);

    await db.query(`UPDATE quotations SET gst_applicable=?,gst_mode=?,gst_amount=?,gst_rate=?,
      gst_summary_json=?,total_amount=?,net_payable_amount=?,document_type=?,line_items_json=? WHERE id=?`,
    [Number(policy.gst_applicable),pricing.gstMode,pricing.gstAmount,pricing.effectiveGstRate,
      JSON.stringify({...pricing.tax,gst:pricing.gstAmount,total:pricing.totalAmount}),pricing.totalAmount,pricing.netPayableAmount,
      policy.gst_applicable ? 'Quotation' : 'Non-GST Quotation',pricing.quotationItems ? JSON.stringify(pricing.quotationItems.items) : null,result.insertId]);
    await gstPolicy.persist(db, result.insertId, policy, null, req.user);
    await equipmentService.save(db, result.insertId, Object.fromEntries(
      ['panel_model', 'panel_wattage_wp', 'panel_dcr', 'inverter_model', 'inverter_phase', 'structure_remarks', 'bom_lines_json'].map(name => [name, current[name] ?? null])
    ));

    if (current.lead_id) await require('../services/leadActivityEvents').enqueue(db,{key:'quotation:created:'+result.insertId,leadId:current.lead_id,type:'Quotation Created',actorId:userId,text:`Draft quotation ${newQuotationNumber} created from ${current.quotation_number}.`,relatedType:'quotation',relatedId:result.insertId});
    return res.status(201).json({
      success: true,
      message: "Quotation duplicated successfully",
      data: {
        id: result.insertId,
        quotation_number: newQuotationNumber,
        public_token: newPublicToken,
      },
    });
  } catch (err) {
    console.error("duplicateQuotation error:", err);
    return res.status(err.status || 500).json({
      success: false,
      message: err.status ? err.message : "Failed to duplicate quotation",
      error: err.message,
    });
  }
};

// ============================================================
// 9. UPDATE QUOTATION STATUS (Quick status change)
// PATCH /api/quotations/:id/status
// ============================================================
const updateQuotationStatus = async (req, res) => {
  let statusConnection;
  try {
    const pool = req.db || defaultDb;
    await ensureTaxColumns(pool, "quotations");
    const { id } = req.params;
    const { status } = req.body;

    if (!["Draft", "Sent", "Accepted", "Rejected"].includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid status value." });
    }

    statusConnection = await pool.getConnection();
    await statusConnection.beginTransaction();
    const db = statusConnection;
    const [existing] = await db.query(`SELECT * FROM quotations WHERE id = ? LIMIT 1 FOR UPDATE`, [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: "Quotation not found." });
    }

    if (existing[0].status !== 'Draft' && status === 'Draft') return res.status(409).json({success:false,message:'Duplicate the issued quotation to create a new draft.'});
    if (existing[0].status === 'Draft' && status !== 'Draft') {
      await quotationGovernance.snapshot(db, existing[0], req.user.id);
      const equipment = equipmentService.normalise({}, existing[0]);
      let bom = [];
      try { bom = JSON.parse(existing[0].bom_lines_json || '[]'); } catch { /* Legacy draft requires review. */ }
      bomService.prepare({ status, bom_lines: bom, bom_confirmation: existing[0].bom_confirmation_json }, existing[0], equipment);
      let confirmation = null;
      try { confirmation = JSON.parse(existing[0].equipment_confirmation_json || 'null'); } catch { /* Unconfirmed legacy draft. */ }
      await equipmentService.save(db, Number(id), equipmentService.confirm(equipment, { status, equipment_confirmation: confirmation }, existing[0]));
      const policy = await gstPolicy.resolve(db, req.body, existing[0], req.user);
      const pricing = gstPolicy.calculate(req.body, existing[0], policy);
      const scopeEquipment = { ...equipment, bom_lines_json: JSON.stringify(bom) };
      const pricingScope = await require('../services/quotationPricingScope').snapshot(db, scopeEquipment, { ...pricing, gstApplicable: policy.gst_applicable }, { ...existing[0], ...req.body });
      await equipmentService.save(db, Number(id), { pricing_scope_json: pricingScope });
      await gstPolicy.applyPricing(db, id, policy, pricing);
      await gstPolicy.persist(db, Number(id), policy, existing[0], req.user);
    }
    await db.query(`UPDATE quotations SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [status, id]);
    if (existing[0].status === 'Draft' && status !== 'Draft') {
      await db.query('UPDATE quotations SET revision_number=?,public_token=? WHERE id=?', [Number(existing[0].revision_number || 1) + 1, crypto.randomBytes(24).toString('hex'), id]);
      const [[issued]] = await db.query('SELECT * FROM quotations WHERE id=?', [id]);
      await quotationGovernance.snapshot(db, issued, req.user.id);
    }
    if (existing[0].lead_id && existing[0].status !== status) await require('../services/leadActivityEvents').enqueue(db,{key:`quotation:status:${id}:${status}:`+require('crypto').randomUUID(),leadId:existing[0].lead_id,type:'Quotation '+status,actorId:req.user.id,text:`Quotation ${existing[0].quotation_number} changed from ${existing[0].status} to ${status}.`,relatedType:'quotation',relatedId:Number(id),oldValue:existing[0].status,newValue:status});


    await db.commit();
    return res.json({
      success: true,
      message: `Quotation status updated to ${status}`,
    });
  } catch (err) {
    console.error("updateQuotationStatus error:", err);
    return res.status(err.status || 500).json({
      success: false,
      message: err.status ? err.message : "Failed to update status",
      error: err.message,
    });
  } finally {
    if (statusConnection) { await statusConnection.rollback().catch(() => {}); statusConnection.release(); }
  }
};

const escapeEmailHtml = (value = "") => String(value).replace(/[&<>\"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}[character]));

const sendQuotationEmail = async (req, res) => {
  try {
    const pool = req.db || defaultDb;
    await ensureTaxColumns(pool, "quotations");
    const { id } = req.params;
    const requestedRecipient = String(req.body?.to || "").trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (requestedRecipient.length > 254 || !emailPattern.test(requestedRecipient)) {
      return res.status(400).json({ success: false, message: "Enter a valid recipient email address." });
    }
    if (!process.env.MAIL_HOST || !process.env.MAIL_USER || !process.env.MAIL_PASS) {
      return res.status(503).json({ success: false, message: "Quotation email is not configured. Contact your administrator." });
    }

    const [rows] = await db.query("SELECT * FROM quotations WHERE id = ? LIMIT 1", [id]);
    if (!rows.length) {
      return res.status(404).json({ success: false, message: "Quotation not found." });
    }

    const quotation = rows[0];
    const host = String(req.get("host") || "").toLowerCase();
    if (!/^[a-z0-9.-]+(?::\d{1,5})?$/.test(host)) {
      return res.status(400).json({ success: false, message: "Could not build a secure proposal link for this request." });
    }
    const publicUrl = `https://${host}/quote/${encodeURIComponent(quotation.public_token || quotation.quotation_number || quotation.id)}`;
    const customerName = escapeEmailHtml(quotation.customer_name || "Customer");
    const quotationNumber = escapeEmailHtml(quotation.quotation_number || `QUO-${quotation.id}`);
    const capacity = escapeEmailHtml(`${quotation.system_capacity_kw || 0} kW`);
    const systemType = escapeEmailHtml(quotation.system_type || "Solar");
    const companyName = escapeEmailHtml(req.clientInfo?.business_name || "Solar CRM");
    const totalAmount = Number(quotation.total_amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
    const subsidyAmount = Number(quotation.subsidy_amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
    const netAmount = Number(quotation.net_payable_amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
    const validUntil = quotation.valid_until
      ? new Date(quotation.valid_until).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
      : "As stated in the proposal";
    const safeUrl = escapeEmailHtml(publicUrl);
    const port = Number(process.env.MAIL_PORT || 587);
    const transporter = nodemailer.createTransport({
      host: process.env.MAIL_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS },
    });

    await transporter.sendMail({
      from: process.env.MAIL_FROM || { name: `${req.clientInfo?.business_name || "Solar CRM"} via Solar CRM`, address: process.env.MAIL_USER },
      to: requestedRecipient,
      replyTo: process.env.MAIL_USER,
      subject: `Solar proposal ${quotationNumber} · ${capacity} system`,
      text: `Dear ${quotation.customer_name || "Customer"},\n\nYour ${capacity} ${quotation.system_type || "Solar"} proposal (${quotation.quotation_number || `QUO-${quotation.id}`}) is ready.\n\nQuotation total: INR ${totalAmount}\nEstimated subsidy: INR ${subsidyAmount}\nNet payable: INR ${netAmount}\nValid until: ${validUntil}\n\nView the proposal and download the PDF: ${publicUrl}\n\nRegards,\n${req.clientInfo?.business_name || "Solar CRM"}`,
      html: `
        <div style="margin:0;background:#f1f5f9;padding:32px 16px;font-family:Arial,sans-serif;color:#0f172a">
          <div style="max-width:620px;margin:0 auto;overflow:hidden;border:1px solid #e2e8f0;border-radius:16px;background:#fff">
            <div style="padding:26px 30px;background:#0f172a;border-bottom:4px solid #d97706">
              <p style="margin:0 0 6px;color:#fbbf24;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase">Solar proposal</p>
              <h1 style="margin:0;color:#fff;font-size:22px">${companyName}</h1>
              <p style="margin:8px 0 0;color:#cbd5e1;font-size:13px">Quotation ${quotationNumber}</p>
            </div>
            <div style="padding:30px">
              <p style="margin:0 0 12px;font-size:16px">Dear ${customerName},</p>
              <p style="margin:0 0 22px;color:#475569;font-size:14px;line-height:1.65">Your solar proposal is ready to review. It includes the system details, commercial summary, terms and a downloadable PDF.</p>
              <div style="margin:0 0 22px;padding:18px;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc">
                <div style="margin-bottom:12px;color:#64748b;font-size:12px">${capacity} · ${systemType}</div>
                <div style="display:flex;justify-content:space-between;margin:8px 0;color:#475569;font-size:13px"><span>Quotation total</span><strong style="color:#0f172a">₹${totalAmount}</strong></div>
                <div style="display:flex;justify-content:space-between;margin:8px 0;color:#475569;font-size:13px"><span>Estimated subsidy</span><strong style="color:#15803d">− ₹${subsidyAmount}</strong></div>
                <div style="display:flex;justify-content:space-between;margin-top:14px;padding-top:12px;border-top:1px solid #e2e8f0;font-size:15px"><strong>Net payable</strong><strong style="color:#0f172a">₹${netAmount}</strong></div>
                <p style="margin:12px 0 0;color:#64748b;font-size:12px">Valid until: ${escapeEmailHtml(validUntil)}</p>
              </div>
              <div style="text-align:center;margin:26px 0">
                <a href="${safeUrl}" style="display:inline-block;padding:13px 22px;border-radius:9px;background:#0f172a;color:#fff;text-decoration:none;font-size:14px;font-weight:700">View proposal &amp; download PDF</a>
              </div>
              <p style="margin:0;color:#64748b;font-size:12px;line-height:1.6">If the button does not open, copy this link into your browser:<br><a href="${safeUrl}" style="color:#1d4ed8;word-break:break-all">${safeUrl}</a></p>
            </div>
            <div style="padding:16px 30px;border-top:1px solid #e2e8f0;background:#f8fafc;color:#94a3b8;font-size:11px">This proposal was shared by ${companyName}. Please contact your solar consultant if you have questions.</div>
          </div>
        </div>
      `,
    });

    if (quotation.lead_id) await require('../services/leadActivityEvents').safe(db,{key:'quotation:email:'+quotation.id+':'+require('crypto').randomUUID(),leadId:quotation.lead_id,type:'Quotation Sent',actorId:req.user.id,text:`Quotation ${quotation.quotation_number} email accepted by the configured mail server.`,relatedType:'quotation',relatedId:quotation.id,metadata:{channel:'email'}});
    return res.json({ success: true, message: `Quotation sent to ${requestedRecipient}.` });
  } catch (err) {
    console.error("sendQuotationEmail error:", err.code || err.message);
    return res.status(502).json({ success: false, message: "Email could not be sent. Check mail settings and try again." });
  }
};

module.exports = {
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
};
