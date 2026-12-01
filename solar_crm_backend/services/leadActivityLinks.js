// Resolve only explicit references. Never infer a historical record from the
// most recent record or from a single remaining record on a lead.
async function resolve(db, entry) {
  if (entry.related_type && entry.related_id) return entry;
  let metadata = entry.metadata || {};
  if (typeof metadata === 'string') { try { metadata = JSON.parse(metadata); } catch (_) { metadata = {}; } }
  const event = String(entry.event_type || entry.action_type || '');
  const text = [entry.old_value, entry.new_value, entry.text, entry.remark].filter(Boolean).join(' ');
  const specs = [
    ['quotation', /Quotation/i, 'quotations', 'quotation_number'],
    ['project', /Project/i, 'projects', 'project_number'],
    ['survey', /Survey|Site Visit/i, 'site_surveys', null],
  ];
  for (const [type, eventPattern, table, numberColumn] of specs) {
    if (!eventPattern.test(event)) continue;
    const id = metadata[`${type}_id`];
    let rows;
    if (id && /^\d+$/.test(String(id))) {
      [rows] = await db.query(`SELECT id FROM ${table} WHERE lead_id=? AND id=? LIMIT 2`, [entry.lead_id, id]);
    } else if (numberColumn) {
      const references = [...new Set(text.match(type === 'quotation' ? /\bQUO-[A-Za-z0-9-]+\b/g : /\bPROJ-[A-Za-z0-9-]+\b/g) || [])];
      if (references.length !== 1) continue;
      [rows] = await db.query(`SELECT id FROM ${table} WHERE lead_id=? AND ${numberColumn}=? LIMIT 2`, [entry.lead_id, references[0]]);
    } else continue;
    if (rows.length === 1) return { ...entry, related_type: type, related_id: rows[0].id };
  }
  return entry;
}
module.exports = { resolve };
