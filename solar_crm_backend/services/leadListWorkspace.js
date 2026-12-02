const cards = require('./leadCardActivity');
const alerts = require('./leadAlerts');
const { canonical } = require('./leadStateSummary');
const alertFilters = ['', 'any', 'overdue', 'unassigned', 'no_contact', 'followup_today', 'no_followup', 'survey_soon', 'quote_idle', 'duplicate'];
const stepFilters = ['', 'call', 'survey', 'quotation', 'followup', 'handover', 'reopen'];
async function list(db, query, roleId, userId, fetchLeads, duplicates) {
  const inactive = query.status_group === 'inactive';
  if (query.status_group && !inactive) throw Object.assign(new Error('Invalid lead status group.'), {status:400});
  const alert = String(query.alert_filter || '');
  const step = String(query.next_step_type || '');
  if (!alertFilters.includes(alert) || !stepFilters.includes(step)) throw Object.assign(new Error('Invalid lead alert or next-step filter.'), {status:400});
  const config = await alerts.preferences(db);
  const now = new Date();
  async function decorate(rows) {
    await cards.decorate(db,rows,roleId);
    await duplicates.decorate(db,'lead',rows);
    await alerts.decorate(db,rows,config,now);
  }
  if (!inactive && !alert && !step && !query.status && query.sort_by!=='next_action_due') {
    const result = await fetchLeads(query,roleId,userId,db);
    await decorate(result.data);
    return result;
  }
  const page = Math.max(1,Math.floor(Number(query.page)||1));
  const limit = Math.min(200,Math.max(1,Math.floor(Number(query.limit)||10)));
  const matches = [];
  let batch = 1;
  // Apply the existing permission-scoped model on every batch, before filtering or pagination.
  while (true) {
    const result = await fetchLeads({...query,status:'',page:batch,limit:200},roleId,userId,db);
    await decorate(result.data);
    for (const row of result.data) {
      const codes = row.alert_codes || [];
      const alertMatch = !alert || (alert==='any' ? codes.length>0 : alert==='overdue' ? codes.some(c=>['followup_overdue','survey_overdue'].includes(c)) : codes.includes(alert));
      if ((!inactive || ['On Hold', 'Lost', 'Invalid'].includes(row.status)) && (!query.status || row.status===canonical(query.status)) && alertMatch && (!step || row.next_step_type===step)) matches.push(row);
    }
    if (!result.data.length || batch*200>=Number(result.total)) break;
    batch++;
  }
  if (query.sort_by==='next_action_due') {
    const due = row => { const value = alerts.instant(row.next_step_at); return Number.isFinite(value) ? value : Infinity; };
    matches.sort((a,b)=>(due(a)-due(b)) || Number(b.id)-Number(a.id));
  }
  return {total:matches.length,page,limit,data:matches.slice((page-1)*limit,page*limit)};
}
module.exports = { list };
