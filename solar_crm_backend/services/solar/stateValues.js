const seed = require('./stateValues.seed.json');
const ready = new WeakMap();
async function ensure(db) {
  if (!db) throw Object.assign(new Error('Company workspace required'), {
    status: 400
  });
  if (!ready.has(db)) ready.set(db, (async () => {
    await db.query(`CREATE TABLE IF NOT EXISTS solar_state_values (state VARCHAR(100) PRIMARY KEY, value_json JSON NOT NULL, revision INT NOT NULL DEFAULT 1)`);
    await db.query(`CREATE TABLE IF NOT EXISTS solar_state_values_history (id BIGINT AUTO_INCREMENT PRIMARY KEY, state VARCHAR(100) NOT NULL, before_json JSON NOT NULL, after_json JSON NOT NULL, changed_by INT NOT NULL, changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    for (const row of seed) await db.query('INSERT IGNORE INTO solar_state_values (state,value_json) VALUES (?,?)', [row.state, JSON.stringify(row)]);
  })().catch(error => {
    ready.delete(db);
    throw error;
  }));
  return ready.get(db);
}
function parse(row) {
  return {
    ...(typeof row.value_json === 'string' ? JSON.parse(row.value_json) : row.value_json),
    revision: row.revision
  };
}
async function list(db) {
  await ensure(db);
  const [rows] = await db.query('SELECT * FROM solar_state_values ORDER BY state');
  return rows.map(parse);
}
function resolve(rows, state, category = 'Residential') {
  const national = rows.find(r => r.state === 'National default');
  const match = rows.find(r => r.state.toLowerCase() === String(state || '').trim().toLowerCase());
  const categoryField = String(category).toLowerCase();
  const field = ['residential', 'commercial', 'industrial'].includes(categoryField) ? categoryField : 'residential';
  const row = match || national;
  return {
    state: match?.state || state || 'National default',
    units_per_kw_year: row.units_per_kw_year ?? national.units_per_kw_year,
    tariff: row[field] ?? national[field] ?? national.residential,
    source: row.source,
    revision: row.revision,
    national_default_used: !match || row.units_per_kw_year == null || row[field] == null,
    updated_at: row.updated_at,
    reference_city: row.reference_city,
    generation_source: row.units_per_kw_year == null ? national.generation_source || national.source : row.generation_source || row.source,
    tariff_source: row[field] == null ? national.tariff_source || national.source : row.tariff_source || row.source,
    national_default_revision: national.revision
  };
}
async function update(db, state, body, userId) {
  if (!seed.some(r => r.state === state)) throw Object.assign(new Error('Unknown state'), {
    status: 400
  });
  const row = {
    state
  };
  for (const key of ['units_per_kw_year', 'residential', 'commercial', 'industrial']) {
    if (state !== 'National default' && (body[key] === '' || body[key] == null)) {
      row[key] = null;
      continue;
    }
    const value = Number(body[key]);
    if (body[key] === '' || body[key] == null || !Number.isFinite(value) || value <= 0 || value > (key === 'units_per_kw_year' ? 3000 : 100)) throw Object.assign(new Error(`Invalid ${key}`), {
      status: 400
    });
    row[key] = value;
  }
  if (typeof body.source !== 'string' || !body.source.trim() || body.source.length > 1000) throw Object.assign(new Error('A named source is required'), {
    status: 400
  });
  for (const key of ['generation_source', 'tariff_source', 'reference_city']) {
    if (body[key] != null && (typeof body[key] !== 'string' || body[key].length > 1000)) throw Object.assign(new Error(`Invalid ${key}`), {
      status: 400
    });
    row[key] = String(body[key] || '').trim();
  }
  row.source = body.source.trim();
  row.updated_at = new Date().toISOString();
  row.updated_by = userId;
  await ensure(db);
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [[before]] = await conn.query('SELECT * FROM solar_state_values WHERE state=? FOR UPDATE', [state]);
    if (!before || Number(body.revision) !== before.revision) throw Object.assign(new Error('State values changed. Reload before saving.'), {
      status: 409
    });
    await conn.query('UPDATE solar_state_values SET value_json=?, revision=revision+1 WHERE state=?', [JSON.stringify(row), state]);
    await conn.query('INSERT INTO solar_state_values_history (state,before_json,after_json,changed_by) VALUES (?,?,?,?)', [state, JSON.stringify(parse(before)), JSON.stringify({
      ...row,
      revision: before.revision + 1
    }), userId]);
    await conn.commit();
    return {
      ...row,
      revision: before.revision + 1
    };
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}
module.exports = {
  list,
  resolve,
  update,
  seed
};
