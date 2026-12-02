const test = require('node:test');
const assert = require('node:assert/strict');
const { decorate } = require('../services/leadCardActivity');
test('card uses shared activity and survey fallback without overwriting an explicit follow-up', async () => {
  const db = { getConnection: async () => ({ beginTransaction: async () => {}, query: async () => [[]], commit: async () => {}, release: () => {} }), query: async (sql, ids) => {
    if (sql.startsWith('SELECT a.*')) { assert.deepEqual(ids, [1, 2, 3]); assert.match(sql,/COALESCE\(b.occurred_at,b.created_at\) DESC,COALESCE\(b.sequence_id,b.id\) DESC,b.id DESC/); return [[{ lead_id: 1, activity_count: 4, actor_name: 'Manager',action_type:'Lead Created' }]]; }
    if (sql.startsWith('SELECT s.id')) return [[{ id: 1, lead_id: 1, status: 'scheduled', scheduled_date: '2026-12-01' }, { id: 2, lead_id: 2, status: 'scheduled', scheduled_date: '2026-12-02' }]];
    return [[]];
  } };
  const rows = [{ id: 1, status: 'Qualified' }, { id: 2, status: 'Qualified', next_follow_up_date: '2026-12-03' }, { id: 3, status: 'New Lead' }];
  await decorate(db, rows, 3);
  assert.equal(rows[0].activity_count, 4);
  assert.equal(rows[0].effective_next_follow_up_date, '2026-12-01');
  assert.equal(rows[1].effective_next_follow_up_date, '2026-12-03');
  assert.equal(rows[2].activity_count, 0); assert.equal(rows[2].next_survey, null);
});
test('restricted roles receive no commercial card activity', async () => {
  await decorate({ query: () => { throw new Error('Unexpected query'); } }, [{ id: 1 }], 4);
});

test('latest remark and actual editor are independent from the latest automatic business event',async()=>{
 const db={getConnection:async()=>({beginTransaction:async()=>{},query:async()=>[[]],commit:async()=>{},release(){}}),query:async sql=>{
  if(sql.startsWith('SELECT a.*'))return [[{lead_id:7,activity_count:3,actor_name:'System',action_type:'Quotation Created',remark:'Quotation created',event_at:'2026-12-03T10:00:00Z'}]];
  if(sql.startsWith('SELECT n.*'))return [[{lead_id:7,remark:'Please call me',actor_name:'Sales User',event_at:'2026-12-03T09:00:00Z'}]];
  if(sql.startsWith('SELECT e.lead_id'))return [[{lead_id:7,actor_name:'Actual Editor',created_at:'2026-12-03T11:00:00Z'}]];
  return [[]];
 }};const rows=[{id:7,status:'Qualified',created_by_name:'Creator'}];await decorate(db,rows,1);assert.equal(rows[0].latest_remark.text,'Please call me');assert.equal(rows[0].latest_remark.actor_name,'Sales User');assert.equal(rows[0].updated_by_name,'Actual Editor');assert.equal(rows[0].latest_activity.actor_name,'System');
});
