const customerWorkspace = require('./customerWorkspace');
const customerOpening = require('./customerOpening');
const projectModel = require('../models/projectModel');

/**
 * Shared service to create a project from a customer record.
 * Used by single conversion, bulk conversion, and CSV import.
 */
async function createProjectFromCustomer(db, customerId, payload = {}, actor = null) {
  const id = Number(customerId);
  if (!Number.isInteger(id) || id <= 0) {
    const err = new Error('Invalid customer ID.');
    err.status = 400;
    throw err;
  }

  await customerWorkspace.accessibleCustomer(db, id, actor);

  const [[customer]] = await db.query(
    'SELECT * FROM customers WHERE id=?',
    [id]
  );
  if (!customer) {
    const err = new Error('Customer not found or archived.');
    err.status = 404;
    throw err;
  }

  if (['archived', 'deleted'].includes(String(customer.status).toLowerCase())) {
    throw Object.assign(new Error('Restore this customer before creating a project.'), { status: 400 });
  }

  // Repeated clicks/retries reuse the existing link, even if no capacity was supplied.
  const [[existing]] = await db.query(
    'SELECT id, project_number FROM projects WHERE is_deleted=0 AND ((lead_id IS NOT NULL AND lead_id=?) OR (customer_id IS NOT NULL AND customer_id=?)) ORDER BY id LIMIT 1',
    [customer.lead_id || 0, id]
  );
  if (existing) return { existing: true, data: existing, message: 'Customer is already linked to a project.' };

  const [opening = {}] = await customerOpening.records(db, [id]);
  const capacity = Number(
    payload.system_capacity_kw ?? payload.capacity_kw ?? opening.plant_size_kw ?? customer.plant_size_kw ?? 0
  );
  if (!Number.isFinite(capacity) || capacity <= 0) {
    const err = new Error('Enter a positive system capacity (kW) before creating a project.');
    err.status = 400;
    throw err;
  }

  const orderDate = payload.order_date || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  if (!customerWorkspace.validDate(orderDate) || new Date(orderDate) > new Date()) {
    const err = new Error('Order date cannot be in the future.');
    err.status = 400;
    throw err;
  }

  const stage = payload.current_stage || payload.stage || 'Order Closed';
  require('./subsidyRules').assertManualStage(stage);
  const assignedTo = payload.assigned_to || customer.assigned_to || null;

  const projectId = await projectModel.createProject(
    db,
    {
      lead_id: customer.lead_id || null,
      customer_id: id,
      customer_name: customer.customer_name,
      customer_phone: customer.mobile_number,
      customer_address: customer.address,
      city: customer.city,
      state: customer.state,
      pincode: customer.pincode,
      system_capacity_kw: capacity,
      stage,
      assigned_to: assignedTo,
      notes: payload.notes || `Created from customer profile (Order Date: ${orderDate}).`,
    },
    actor?.id || null
  );

  if (customer.lead_id) {
    await db.query(
      "UPDATE leads SET customer_id=?, status=CASE WHEN status NOT IN ('Lost','Invalid') THEN 'Won' ELSE status END WHERE id=?",
      [id, customer.lead_id]
    );
  }
  await db.query('UPDATE projects SET customer_id=? WHERE id=?', [id, projectId]);

  const [[project]] = await db.query('SELECT id, project_number FROM projects WHERE id=?', [projectId]);

  return {
    existing: false,
    data: project,
    message: 'Customer converted to project successfully.',
  };
}

module.exports = { createProjectFromCustomer };
