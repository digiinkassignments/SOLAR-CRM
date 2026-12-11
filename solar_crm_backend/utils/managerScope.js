// Scope is attached to a request-local database facade, never to the shared pool.
const managerId = db => Number.isSafeInteger(db?.managerScopeId) && db.managerScopeId > 0 ? db.managerScopeId : null;
const team = id => `SELECT id FROM users WHERE manager_id=${Number(id)} AND role_id=3 AND is_deleted=0`;
// Exact source aliases include the capture integration's canonical Meta Ads source.
const metaLead = (alias='l') => `LOWER(TRIM(COALESCE(${alias}.lead_source,''))) IN ('meta ads','facebook','instagram','facebook ads','instagram ads')`;
const leadFor = (id, alias='l') => `${alias}.is_deleted=0 AND (${alias}.assigned_to=${Number(id)} OR ${alias}.assigned_to IN (${team(id)}) OR ${metaLead(alias)})`;
const lead = (db, alias='l') => managerId(db) ? ` AND ${leadFor(managerId(db),alias)}` : '';
const linked = (db, expression) => managerId(db) ? ` AND ${expression} IN (SELECT ml.id FROM leads ml WHERE ${leadFor(managerId(db),'ml')})` : '';
const ownedLeadFor = (id, alias='l') => `${alias}.is_deleted=0 AND (${alias}.assigned_to=${Number(id)} OR ${alias}.assigned_to IN (${team(id)}))`;
const customerFor = (id, alias='mc') => `(${alias}.assigned_to=${Number(id)} OR ${alias}.lead_id IN (SELECT cl.id FROM leads cl WHERE ${ownedLeadFor(id,'cl')}) OR (${alias}.lead_id IS NULL AND ${alias}.assigned_to IN (${team(id)})))`;
const customerLinked = (db, leadExpression, customerExpression) => managerId(db) ? ` AND (${leadExpression} IN (SELECT ml.id FROM leads ml WHERE ${leadFor(managerId(db),'ml')}) OR ${customerExpression} IN (SELECT mc.id FROM customers mc WHERE ${customerFor(managerId(db))}))` : '';
const facades=new WeakMap();
function facade(pool,id) {
  let cache=facades.get(pool);if(!cache){cache=new Map();facades.set(pool,cache);}
  if(!cache.has(id))cache.set(id,new Proxy(pool,{get(target,key){if(key==='managerScopeId')return id;const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;}}));
  return cache.get(id);
}
module.exports={metaLead,managerId,team,leadFor,lead,linked,customerFor,customerLinked,facade};
