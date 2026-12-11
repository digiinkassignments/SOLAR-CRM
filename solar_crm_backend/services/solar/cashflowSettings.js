const defaults = Object.freeze({
  tariff_escalation_percent: 4,
  annual_degradation_percent: 0.5,
  free_maintenance_years: 5,
  annual_maintenance: null
});
const ready = new WeakMap();
async function ensure(db) {
  if (!db) throw Object.assign(new Error('Company workspace required'), {
    status: 400
  });
  if (!ready.has(db)) ready.set(db, (async () => {
    await db.query('CREATE TABLE IF NOT EXISTS solar_cashflow_settings (id INT PRIMARY KEY, value_json JSON NOT NULL, revision INT NOT NULL DEFAULT 1)');
    await db.query('CREATE TABLE IF NOT EXISTS solar_cashflow_history (id BIGINT AUTO_INCREMENT PRIMARY KEY, before_json JSON NOT NULL, after_json JSON NOT NULL, changed_by INT NOT NULL, changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)');
    await db.query('INSERT IGNORE INTO solar_cashflow_settings (id,value_json) VALUES (1,?)', [JSON.stringify(defaults)]);
  })().catch(e => {
    ready.delete(db);
    throw e;
  }));
  return ready.get(db);
}
const parse = row => ({
  ...JSON.parse(typeof row.value_json === 'string' ? row.value_json : JSON.stringify(row.value_json)),
  revision: row.revision
});
async function get(db) {
  await ensure(db);
  const [[row]] = await db.query('SELECT * FROM solar_cashflow_settings WHERE id=1');
  return parse(row);
}
async function save(db, body, userId) {
  const value = {};
  for (const [key, max] of [['tariff_escalation_percent', 30], ['annual_degradation_percent', 10], ['free_maintenance_years', 25], ['annual_maintenance', 10000000]]) {
    if (key === 'annual_maintenance' && (body[key] === null || body[key] === '' || body[key] === undefined)) {
      value[key] = null;
      continue;
    }
    const n = Number(body[key]);
    if (body[key] === null || body[key] === '' || body[key] === undefined || !Number.isFinite(n) || n < 0 || n > max || key === 'free_maintenance_years' && !Number.isInteger(n)) throw Object.assign(new Error(`Invalid ${key}`), {
      status: 400
    });
    value[key] = n;
  }
  value.updated_by = userId;
  value.updated_at = new Date().toISOString();
  await ensure(db);
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [[row]] = await conn.query('SELECT * FROM solar_cashflow_settings WHERE id=1 FOR UPDATE');
    if (Number(body.revision) !== row.revision) throw Object.assign(new Error('Assumptions changed. Reload before saving.'), {
      status: 409
    });
    await conn.query('UPDATE solar_cashflow_settings SET value_json=?,revision=revision+1 WHERE id=1', [JSON.stringify(value)]);
    await conn.query('INSERT INTO solar_cashflow_history (before_json,after_json,changed_by) VALUES (?,?,?)', [JSON.stringify(parse(row)), JSON.stringify({
      ...value,
      revision: row.revision + 1
    }), userId]);
    await conn.commit();
    return {
      ...value,
      revision: row.revision + 1
    };
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}
module.exports = {
  defaults,
  get,
  save
};
