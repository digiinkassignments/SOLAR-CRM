# Legacy handover stage normalization

The explicit tenant-local `normalize(db)` function in `solar_crm_backend/services/handoverLegacyStages.js` converts active projects at the retired `Handover Done` stage to `Handover` and marks their active handover records `Completed`. If there is no active handover, it inserts a minimal completed record. Deleted handovers are preserved, and a new active record is created instead of restoring them.

This migration preserves existing evidence, dates, project stage timestamps, and every stage-history row. It does not invent training, app-demo, payment, signature, handover-date, customer-rating or warranty evidence. The old stage supplies the legacy completion state; new and edited completions remain subject to current completion validation.

## Controlled execution

This function does not run on import, page reads, schema preparation or application startup. The owner-authorized 20 December release normalized one legacy project after backup and verification. No automatic migration runs on page reads; future tenants still require the controlled execution below. See `handover-deployment-2026-12-20.md`.

1. Obtain explicit approval and a verified backup for the intended tenant. Apply the normal project/handover schema preparation first, outside the migration transaction.
2. Review the active legacy-project count in that tenant database: `SELECT COUNT(*) FROM projects WHERE is_deleted = 0 AND stage = 'Handover Done'`.
3. Use the existing trusted tenant connection resolver to obtain that tenant's MySQL pool. Invoke `await require('./services/handoverLegacyStages').normalize(tenantPool)` from a controlled backend operator context. Do not use a default or master pool.
4. Record the returned `projects`, `handoversUpdated` and `handoversCreated` counts. Verify the active legacy-project count is zero; verify deleted projects and stage history are unchanged.
5. A second invocation returns zero counts. An error rolls back the transaction; investigate before retrying. Existing handover/project writers should be paused during the maintenance window so no concurrent writer inserts an extra handover outside this migration's project locks.

There is no new table, automatic tenant sweep, HTTP endpoint or destructive schema change. Restoring the old UI stage is not an appropriate rollback; retain the backup and review any data rollback separately.
