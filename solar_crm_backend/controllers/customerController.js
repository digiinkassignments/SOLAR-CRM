const duplicates = require('../services/duplicateRecords');
const customerModel = require('../models/customerModel');
const { db: defaultDb } = require('../config/db');

// 1. Get All Customers (with KPIs)
const getCustomers = async (req, res) => {
  try {
    const db = req.db || defaultDb;
    const filters = {
      search: req.query.search,
      city: req.query.city,
      requirement: req.query.requirement,
      role_id: req.user?.role_id,
      portal_role: req.user?.portal_role,
      user_id: req.user?.id,
    };

    const rows = await customerModel.getCustomers(filters, db);
    await duplicates.decorate(db, 'customer', rows);

    // Compute stats summary
    const stats = {
      totalCustomers: rows.length,
      totalCapacityKw: rows.reduce((acc, c) => acc + (parseFloat(c.total_system_kw) || 0), 0),
      totalBilled: rows.reduce((acc, c) => acc + (parseFloat(c.total_billed_amount) || 0), 0),
      totalPaid: rows.reduce((acc, c) => acc + (parseFloat(c.total_paid_amount) || 0), 0),
      totalBalance: rows.reduce((acc, c) => acc + (parseFloat(c.total_balance_amount) || 0), 0),
    };

    return res.json({
      success: true,
      stats,
      data: rows,
    });
  } catch (error) {
    console.error('getCustomers error:', error);
    return res.status(error.status || 500).json({
      success: false,
      message: 'Failed to fetch customers.',
      error: error.status ? error.message : undefined,
      code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
      duplicates: error.duplicates,
    });
  }
};

// 2. Get Single Customer 360° Profile
const getCustomerById = async (req, res) => {
  try {
    const db = req.db || defaultDb;
    const { id } = req.params;

    await require('../services/customerWorkspace').accessibleCustomer(db, id, req.user, { readOnly: true });
    const customer = await customerModel.getCustomerById(id, db);
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found.',
      });
    }

    await duplicates.decorate(db, 'customer', [customer]);
    if (Number(req.user.role_id) === 2) require('../utils/customerPrivacy').mask(customer);
    return res.json({
      success: true,
      data: customer,
    });
  } catch (error) {
    console.error('getCustomerById error:', error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : 'Failed to fetch customer profile.',
      error: error.status ? error.message : undefined,
      code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
      duplicates: error.duplicates,
    });
  }
};

// 3. Create Customer Manually
const createCustomer = async (req, res) => {
  try {
    const db = req.db || defaultDb;
    const userId = req.user?.id || null;

    const { customer_name, mobile_number } = req.body;
    req.body.solar_requirement = require('../services/quotationGstPolicy').customerType(
      req.body.customer_type ?? req.body.solar_requirement
    );
    if (!customer_name || !mobile_number) {
      return res.status(400).json({
        success: false,
        message: 'Customer name and mobile number are required.',
      });
    }

    if (
      req.body.lead_source != null &&
      (typeof req.body.lead_source !== 'string' || req.body.lead_source.length > 150)
    )
      return res
        .status(400)
        .json({ success: false, message: 'Lead source must be text up to 150 characters.' });
    await customerModel.ensureCustomerTables(db);
    await require('../services/customerOpening').ensure(db);
    const created = await duplicates.locked(
      db,
      req.body,
      async (connection) => {
        const [[retry]] = req.body.request_key
          ? await connection.query(
              'SELECT customer_id FROM customer_opening_records WHERE request_key=? AND recorded_by=?',
              [req.body.request_key, userId]
            )
          : [[]];
        const matches = await duplicates.check(
          connection,
          req.body,
          req.user,
          'customer',
          retry?.customer_id
        );
        const created = await customerModel.createCustomer(
          req.body,
          userId,
          connection,
          (connection, created) =>
            duplicates.record(connection, 'customer', created.id, matches, req.body, req.user)
        );
        return created;
      },
      ['customer-code']
    );
    return res.status(201).json({
      success: true,
      message: 'Customer created successfully.',
      data: created,
    });
  } catch (error) {
    if (!error.status) console.error('createCustomer error:', error.code || error.name);
    return res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : 'Failed to create customer.',
      error: error.status ? error.message : undefined,
      code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
      duplicates: error.duplicates,
    });
  }
};

// 4. Update Customer Profile
const updateCustomer = async (req, res) => {
  try {
    const db = req.db || defaultDb;
    const { id } = req.params;

    if (
      req.body.lead_source != null &&
      (typeof req.body.lead_source !== 'string' || req.body.lead_source.length > 150)
    )
      return res
        .status(400)
        .json({ success: false, message: 'Lead source must be text up to 150 characters.' });
    await require('../services/customerWorkspace').accessibleCustomer(db, id, req.user);
    const [[existing]] = await db.query('SELECT * FROM customers WHERE id=?', [id]);
    req.body.solar_requirement = require('../services/quotationGstPolicy').customerType(
      req.body.customer_type ?? req.body.solar_requirement ?? existing?.solar_requirement
    );
    const phonesChanged =
      existing &&
      ['mobile_number', 'alternate_number'].some(
        (key) =>
          req.body[key] !== undefined && String(req.body[key] || '') !== String(existing[key] || '')
      );
    if (phonesChanged) {
      const payload = { ...existing, ...req.body };
      await duplicates.locked(db, payload, async (connection) => {
        const matches = await duplicates.check(connection, payload, req.user, 'customer', id);
        await customerModel.updateCustomer(id, payload, connection, (connection) =>
          duplicates.record(connection, 'customer', Number(id), matches, payload, req.user)
        );
      });
    } else await customerModel.updateCustomer(id, { ...existing, ...req.body }, db);
    return res.json({
      success: true,
      message: 'Customer updated successfully.',
    });
  } catch (error) {
    if (!error.status) console.error('updateCustomer error:', error.code || error.name);
    return res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : 'Failed to update customer.',
      error: error.status ? error.message : undefined,
      code: error.code === 'DUPLICATE_RECORD' ? error.code : undefined,
      duplicates: error.duplicates,
    });
  }
};

// 5. Delete Customer (Super Admin only)
const deleteCustomer = require('./customerDeletionController').archive;

const convertCustomerToProject = async (req, res) => {
  try {
    const db = req.db || defaultDb;
    const { createProjectFromCustomer } = require('../services/createProjectFromCustomer');
    const result = await createProjectFromCustomer(db, req.params.id, req.body || {}, req.user);
    return res.status(result.existing ? 200 : 201).json({
      success: true,
      existing: result.existing,
      data: result.data,
      message: result.message,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : 'Could not convert customer to project.',
    });
  }
};

const bulkConvertCustomersToProjects = async (req, res) => {
  try {
    const db = req.db || defaultDb;
    const { createProjectFromCustomer } = require('../services/createProjectFromCustomer');
    const rawIds = req.body?.customer_ids;
    if (!Array.isArray(rawIds) || !rawIds.length || rawIds.length > 100 || rawIds.some(id => !Number.isSafeInteger(Number(id)) || Number(id) <= 0)) {
      return res.status(400).json({ success: false, message: 'Select between 1 and 100 valid customers.' });
    }
    const ids = [...new Set(rawIds.map(Number))];
    const created = [];
    const skipped = [];
    const errors = [];
    for (const cid of ids) {
      try {
        const result = await createProjectFromCustomer(db, cid, req.body || {}, req.user);
        if (result.existing) skipped.push({ customer_id: cid, project: result.data });
        else created.push({ customer_id: cid, project: result.data });
      } catch (err) {
        errors.push({ customer_id: cid, message: err.message || 'Failed' });
      }
    }
    return res.status(200).json({
      success: true,
      data: { created, skipped, errors },
      message: `Created ${created.length} project(s), skipped ${skipped.length}, failed ${errors.length}.`,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Bulk conversion failed.' });
  }
};

module.exports = {
  getCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  convertCustomerToProject,
  bulkConvertCustomersToProjects,
};
