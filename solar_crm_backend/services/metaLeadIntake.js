const { leadFields } = require('../utils/integrationSecurity');
const duplicates = require('./duplicateRecords');
const intake = require('./automaticLeadIntake');

// Meta's Create lead button can send literal "<test lead: dummy data ...>"
// strings as contact details. Acknowledge these without inventing CRM contacts.
async function receive(req, externalId, lead, remark, options = {}) {
  const contacts = (lead.field_data || []).filter(f =>
    ['full_name', 'first_name', 'last_name', 'phone', 'phone_number'].includes(String(f.name).toLowerCase()));
  const placeholder = contacts.some(f => /^\s*<test lead:\s*dummy data\b/i.test(String(f.values?.[0] || '')));
  let fields, status, detail;
  if (placeholder) {
    status = 'test_ignored';
    detail = 'Meta supplied placeholder test contact data. Use Preview form with a real test name and valid Indian mobile number to verify CRM lead creation.';
  } else {
    try {
      fields = options.mapFields ? options.mapFields(lead) : leadFields(lead.field_data);
      fields.mobile_number = duplicates.normalize(fields.mobile_number);
    } catch {
      status = 'rejected';
      detail = 'Missing name or invalid Indian mobile number. Check the form contact fields; no CRM lead was created.';
    }
  }
  if (status) {
    await req.db.query(
      "INSERT IGNORE INTO crm_integration_events(provider,external_id,event_type,status,detail) VALUES ('meta_ads',?,'lead',?,?)",
      [String(externalId).slice(0, 191), status, detail]);
    return { status, imported: false };
  }
  return intake.receive(req, 'meta_ads', externalId, fields, remark);
}

module.exports = { receive };
