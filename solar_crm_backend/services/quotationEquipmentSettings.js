const ready = new WeakMap();
async function ensure(db) {
  if (!ready.has(db)) ready.set(db, (async () => {
    await db.query(`CREATE TABLE IF NOT EXISTS quotation_equipment_settings (
      id INT PRIMARY KEY, inverter_ratio_min DECIMAL(8,3) NOT NULL DEFAULT 0.8,
      inverter_ratio_max DECIMAL(8,3) NOT NULL DEFAULT 1.5,
      updated_by INT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`);
    await db.query('INSERT IGNORE INTO quotation_equipment_settings (id) VALUES (1)');
    const [columns] = await db.query('SHOW COLUMNS FROM quotation_equipment_settings');
    await db.query(`CREATE TABLE IF NOT EXISTS quotation_equipment_settings_audit (
      id BIGINT AUTO_INCREMENT PRIMARY KEY, actor_id INT NOT NULL, reason VARCHAR(1000) NOT NULL,
      old_value LONGTEXT NULL, new_value LONGTEXT NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);
    for (const [name, type] of [['hsn_config_json', 'LONGTEXT NULL'], ['hsn_approved_by', 'INT NULL'], ['hsn_approved_at', 'DATETIME NULL']]) {
      if (!columns.some(column => column.Field === name)) {
        try { await db.query(`ALTER TABLE quotation_equipment_settings ADD COLUMN ${name} ${type}`); }
        catch (error) { if (error.code !== 'ER_DUP_FIELDNAME') throw error; }
      }
    }
  })().catch(error => { ready.delete(db); throw error; }));
  return ready.get(db);
}
async function read(db) {
  const [[row]] = await db.query('SELECT inverter_ratio_min,inverter_ratio_max FROM quotation_equipment_settings WHERE id=1');
  return row;
}
async function updateLocked(db, body, actor) {
  const min = Number(body.inverter_ratio_min), max = Number(body.inverter_ratio_max);
  if (body.inverter_ratio_min === '' || body.inverter_ratio_max === '' || !Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || min >= max || max > 100 || Math.round(min * 1000) === Math.round(max * 1000)) {
    throw Object.assign(new Error('Enter positive ratio limits with minimum below maximum (up to 100, three decimals).'), { status: 400 });
  }
  await db.query(`UPDATE quotation_equipment_settings SET inverter_ratio_min=?,inverter_ratio_max=?,updated_by=? WHERE id=1`, [min, max, actor]);
  return read(db);
}
async function update(db, body, actor) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    await connection.query('SELECT id FROM quotation_equipment_settings WHERE id=1 FOR UPDATE');
    const result = await updateLocked(connection, body, actor);
    await connection.commit();
    return result;
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}
module.exports = { ensure, read, update };
