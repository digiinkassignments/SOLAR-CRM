'use strict';

/** Explicit, tenant-local data migration. Never invoke from a read or import.
 * The legacy stage is the only completion evidence being normalized; this must
 * not fabricate training, payment, signature or handover-date evidence.
 * Call only with the approved tenant pool, after its schema has been prepared.
 */
async function normalize(db) {
  if (!db || typeof db.getConnection !== 'function') {
    throw new TypeError('A tenant database pool is required');
  }
  const connection = await db.getConnection();
  let began = false;
  try {
    await connection.beginTransaction();
    began = true;
    const [projects] = await connection.query(
      "SELECT id FROM projects WHERE is_deleted = 0 AND stage = ? ORDER BY id FOR UPDATE",
      ['Handover Done']
    );
    const result = { projects: 0, handoversUpdated: 0, handoversCreated: 0 };
    for (const project of projects) {
      const [handovers] = await connection.query(
        'SELECT id, handover_status FROM project_handover WHERE project_id = ? AND is_deleted = 0 ORDER BY id FOR UPDATE',
        [project.id]
      );
      if (handovers.length) {
        const [updated] = await connection.query(
          "UPDATE project_handover SET handover_status = ?, updated_at = updated_at WHERE project_id = ? AND is_deleted = 0 AND (handover_status IS NULL OR handover_status <> ?)",
          ['Completed', project.id, 'Completed']
        );
        result.handoversUpdated += updated.affectedRows;
      } else {
        // Override incidental UI defaults so no rating or warranty agreement is
        // invented for a legacy project with no active handover record.
        await connection.query(
          'INSERT INTO project_handover (project_id, handover_status, customer_rating, module_warranty_years, inverter_warranty_years, workmanship_warranty_years, amc_warranty_years, review_status) VALUES (?, ?, NULL, NULL, NULL, NULL, NULL, NULL)',
          [project.id, 'Completed']
        );
        result.handoversCreated++;
      }
      const [updated] = await connection.query(
        'UPDATE projects SET stage = ?, updated_at = updated_at WHERE id = ? AND is_deleted = 0 AND stage = ?',
        ['Handover', project.id, 'Handover Done']
      );
      if (updated.affectedRows !== 1) throw new Error('Legacy handover project changed during normalization');
      result.projects++;
    }
    await connection.commit();
    began = false;
    return result;
  } catch (error) {
    if (began) {
      try { await connection.rollback(); } catch (rollbackError) { error.rollbackError = rollbackError; }
    }
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { normalize };
