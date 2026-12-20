'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalize } = require('../services/handoverLegacyStages');

function fixture(fail = false) {
  let projects = [{ id: 1, stage: 'Handover Done', is_deleted: 0, stage_updated_at: 'original' }, { id: 2, stage: 'Handover Done', is_deleted: 0 }, { id: 3, stage: 'Handover Done', is_deleted: 1 }, { id: 4, stage: 'Subsidy Applied', is_deleted: 0 }];
  let handovers = [{ id: 10, project_id: 1, is_deleted: 0, handover_status: 'Pending', training_completed: 'Pending', handover_date: '2026-01-01', remarks: 'Original evidence' }, { id: 11, project_id: 2, is_deleted: 1, handover_status: 'Pending' }];
  let snapshot, released = 0, committed = 0, rolledBack = 0;
  const sqls = [];
  const connection = {
    beginTransaction: async () => { snapshot = structuredClone({ projects, handovers }); },
    commit: async () => { committed++; },
    rollback: async () => { projects = snapshot.projects; handovers = snapshot.handovers; rolledBack++; },
    release: () => { released++; },
    query: async (sql, args) => {
      sqls.push(sql);
      assert.equal((sql.match(/\?/g) || []).length, args.length);
      assert.doesNotMatch(sql, /project_stage_logs|\bDELETE\b|\bALTER\b|CREATE TABLE/i);
      if (sql.startsWith('SELECT id FROM projects')) return [projects.filter(p => !p.is_deleted && p.stage === args[0])];
      if (sql.startsWith('SELECT id, handover_status')) return [handovers.filter(h => h.project_id === args[0] && !h.is_deleted)];
      if (sql.startsWith('UPDATE project_handover')) {
        let affectedRows = 0;
        for (const h of handovers) if (h.project_id === args[1] && !h.is_deleted && h.handover_status !== args[2]) { h.handover_status = args[0]; affectedRows++; }
        return [{ affectedRows }];
      }
      if (sql.startsWith('INSERT INTO')) { handovers.push({ id: 12, project_id: args[0], is_deleted: 0, handover_status: args[1] }); return [{ affectedRows: 1 }]; }
      if (sql.startsWith('UPDATE projects')) {
        if (fail && args[1] === 2) throw new Error('Synthetic write failure');
        const p = projects.find(p => p.id === args[1] && !p.is_deleted && p.stage === args[2]);
        if (p) p.stage = args[0];
        return [{ affectedRows: p ? 1 : 0 }];
      }
      throw new Error(`Unexpected query: ${sql}`);
    }
  };
  return { db: { getConnection: async () => connection }, state: () => ({ projects, handovers, released, committed, rolledBack, sqls }) };
}

test('explicit legacy normalization preserves evidence/history and excludes deleted or later-stage projects', async () => {
  const f = fixture();
  assert.deepEqual(await normalize(f.db), { projects: 2, handoversUpdated: 1, handoversCreated: 1 });
  const s = f.state();
  assert.deepEqual(s.projects.map(p => p.stage), ['Handover', 'Handover', 'Handover Done', 'Subsidy Applied']);
  assert.equal(s.projects[0].stage_updated_at, 'original');
  assert.deepEqual(s.handovers[0], { id: 10, project_id: 1, is_deleted: 0, handover_status: 'Completed', training_completed: 'Pending', handover_date: '2026-01-01', remarks: 'Original evidence' });
  assert.equal(s.handovers[1].handover_status, 'Pending');
  assert.equal(s.handovers[2].handover_date, undefined);
  assert.equal(s.handovers[2].training_completed, undefined);
  assert.equal(s.released, 1); assert.equal(s.committed, 1);
  assert.equal(s.sqls.filter(sql => sql.startsWith('SELECT')).every(sql => sql.endsWith('FOR UPDATE')), true);
  assert.deepEqual(await normalize(f.db), { projects: 0, handoversUpdated: 0, handoversCreated: 0 });
  assert.equal(f.state().handovers.length, 3);
});

test('normalization rolls back every project and handover on a partial failure and releases the connection', async () => {
  const f = fixture(true), before = structuredClone(f.state());
  await assert.rejects(normalize(f.db), /Synthetic write failure/);
  const after = f.state();
  assert.deepEqual(after.projects, before.projects); assert.deepEqual(after.handovers, before.handovers);
  assert.equal(after.rolledBack, 1); assert.equal(after.committed, 0); assert.equal(after.released, 1);
});

test('normalization requires an explicit tenant pool and does not silently select a default database', async () => {
  await assert.rejects(normalize(), /tenant database pool/);
  await assert.rejects(normalize({ query() {} }), /tenant database pool/);
});
