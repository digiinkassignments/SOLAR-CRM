const test = require('node:test');
const assert = require('node:assert/strict');
const duplicates = require('../services/duplicateRecords');

test('Indian phone canonicalization matches supported prefixes and rejects truncation', () => {
  for (const phone of ['9928901234', '+91 99289-01234', '09928901234', '(+91) 99289 01234']) {
    assert.equal(duplicates.normalize(phone), '9928901234');
  }
  for (const phone of ['1234567890', '99999999999', '91919928901234', 'abc9928901234', '98765']) {
    assert.throws(() => duplicates.normalize(phone), { status: 400 });
  }
  assert.equal(duplicates.normalize('', true), null);
  assert.equal(duplicates.mask('+91 99289 01234'), '99289xxx34');
});

test('transaction deadlock retry rolls back before replay and commits once', async () => {
  const calls = [];
  const connection = {
    beginTransaction: async () => calls.push('begin'),
    rollback: async () => calls.push('rollback'),
    commit: async () => calls.push('commit'),
  };
  let attempts = 0;
  const value = await duplicates.transaction(connection, async () => {
    if (++attempts === 1) throw Object.assign(new Error('deadlock'), { code: 'ER_LOCK_DEADLOCK' });
    return 42;
  });
  assert.equal(value, 42);
  assert.deepEqual(calls, ['begin', 'rollback', 'begin', 'commit']);
});

test('validation errors roll back without retrying writes', async () => {
  let attempts = 0,
    rollbacks = 0,
    commits = 0;
  const connection = {
    beginTransaction: async () => {},
    rollback: async () => rollbacks++,
    commit: async () => commits++,
  };
  await assert.rejects(
    duplicates.transaction(connection, async () => {
      attempts++;
      throw Object.assign(new Error('Reason required'), { status: 400 });
    }),
    { status: 400 }
  );
  assert.equal(attempts, 1);
  assert.equal(rollbacks, 1);
  assert.equal(commits, 0);
});

test('short names do not issue a record search after schema preparation', async () => {
  let queries = 0;
  const db = {
    query: async (sql) => {
      if (sql.startsWith('SHOW COLUMNS'))
        return [
          [
            ...[
              'mobile_number',
              'alternate_number',
              'customer_phone',
              'dup_mobile_number',
              'dup_alternate_number',
              'dup_customer_phone',
            ].map((Field) => ({ Field })),
          ],
        ];
      if (sql.startsWith('SHOW INDEX')) return [[{ Key_name: 'idx_duplicate_name' }]];
      if (sql.startsWith('WITH matches')) queries++;
      return [[]];
    },
  };
  assert.deepEqual(await duplicates.search(db, { name: 'Po' }, { role_id: 3, id: 1 }), {
    data: [],
    total: 0,
  });
  assert.equal(queries, 0);
});
