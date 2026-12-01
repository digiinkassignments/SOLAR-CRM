const managerScope = require('../utils/managerScope');
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const number = value => Number(value || 0);
const fields = ['document_kind','document_id','document_number','customer_name','customer_type','gst_applicable','document_title','document_date','issuing_user','user_basis','amount_without_gst','gst_amount','amount_with_gst','tax_unknown'];
async function access(db, user) {
  const [[current]] = await db.query('SELECT u.id,u.role_id,u.status,u.is_deleted,r.role_name,r.permissions FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id=?', [user?.id]);
  if (!current || current.is_deleted || String(current.status).toLowerCase() !== 'active' || Number(current.role_id) !== Number(user.role_id)) fail('Your access changed. Sign in again.', 403);
  let permissions = current.permissions;
  if (typeof permissions === 'string') { try { permissions = JSON.parse(permissions); } catch { permissions = []; } }
  const privileged = Number(current.role_id) === 1 || current.role_name === 'Finance';
  if (!privileged && Number(current.role_id) !== 2 && !(Array.isArray(permissions) && permissions.includes('reports:view'))) fail('Report access denied.', 403);
  return { ...current, privileged };
}
function filters(params = {}, privileged = false) {
  const view = params.view || 'revenue';
  if (!['revenue','gst','non-gst'].includes(view)) fail('Invalid billing report.');
  if (view === 'non-gst' && !privileged) fail('Non-GST report is available to Super Admin and Finance only.', 403);
  const args = [], parts = ['1=1'];
  if (view === 'revenue') parts.push("d.document_kind<>'Quotation'");
  if (view === 'gst') parts.push("d.document_kind<>'Quotation' AND d.customer_type='Commercial' AND d.gst_applicable=1 AND (d.document_kind='Credit Note' OR d.document_title='Tax Invoice')");
  if (view === 'non-gst') parts.push('d.gst_applicable=0');
  for (const key of ['from','to']) if (params[key]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(params[key]) || !Number.isFinite(Date.parse(params[key]+'T00:00:00Z')) || new Date(params[key]+'T00:00:00Z').toISOString().slice(0,10) !== params[key]) fail('Use valid report dates.');
    parts.push(`d.document_date ${key === 'from' ? '>=' : '<='} ?`); args.push(params[key]);
  }
  if (params.from && params.to && params.from > params.to) fail('From date must not be after To date.');
  return { view, sql: parts.join(' AND '), args };
}
async function source(db, actor) {
  const columns = {};
  for (const table of ['invoices','quotations']) {
    const [rows] = await db.query('SHOW COLUMNS FROM '+table); columns[table] = new Set(rows.map(r=>r.Field));
  }
  const col = (table, alias, name, fallback='NULL') => columns[table].has(name) ? `${alias}.${name}` : fallback;
  const scope = alias => {
    if (actor.privileged) return '';
    if (Number(actor.role_id) === 2) return ` AND ${alias}.lead_id IN (SELECT l.id FROM leads l WHERE ${managerScope.leadFor(actor.id,'l')})`;
    return ` AND (${alias}.created_by=${Number(actor.id)} OR ${alias}.lead_id IN (SELECT id FROM leads WHERE is_deleted=0 AND assigned_to=${Number(actor.id)}))`;
  };
  const valid = (table, alias) => `${columns[table].has('is_deleted') ? `COALESCE(${alias}.is_deleted,0)=0` : '1=1'} AND ${columns[table].has('is_test') ? `COALESCE(${alias}.is_test,0)=0` : '1=1'} AND LOWER(COALESCE(${alias}.status,'')) NOT IN ('draft','cancelled','canceled','void')${scope(alias)}`;
  const tax = alias => `CASE WHEN COALESCE(${alias}.gst_applicable,1)=0 OR ${alias}.gst_mode='none' THEN 0 ELSE 1 END`;
  const invoiceType = col('invoices','i','customer_type');
  const quoteType = col('quotations','q','customer_type');
  const invoiceDate = `COALESCE(${col('invoices','i','invoice_date')},DATE(CONVERT_TZ(${col('invoices','i','issued_at')},'+00:00','+05:30')),DATE(CONVERT_TZ(i.created_at,'+00:00','+05:30')))`;
  // Issue audit identifies the actual issuing user. Legacy documents explicitly fall back to creator.
  const issuer = '(SELECT a.actor_id FROM crm_invoice_billing_audit a WHERE a.invoice_id=i.id AND a.action IN (\'Invoice issued\',\'Draft issued\') ORDER BY a.id LIMIT 1)';
  const creditTax = "CASE WHEN JSON_VALID(c.snapshot_json) THEN COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(c.snapshot_json,'$.gst_amount')) AS DECIMAL(16,2)),0) ELSE 0 END";
  return `SELECT 'Invoice' document_kind,i.id document_id,i.invoice_number document_number,i.customer_name,
    ${invoiceType} customer_type,${tax('i')} gst_applicable,
    COALESCE(${col('invoices','i','document_type')},CASE WHEN ${tax('i')}=1 THEN 'Tax Invoice' ELSE 'Invoice' END) document_title,
    ${invoiceDate} document_date,COALESCE(u.full_name,'Not recorded') issuing_user,
    CASE WHEN ${issuer} IS NULL THEN 'Creator (legacy fallback)' ELSE 'Issue audit' END user_basis,
    COALESCE(i.gross_total,0)-CASE WHEN ${tax('i')}=1 THEN COALESCE(i.gst_amount,0) ELSE 0 END amount_without_gst,
    CASE WHEN ${tax('i')}=1 THEN COALESCE(i.gst_amount,0) ELSE 0 END gst_amount,COALESCE(i.gross_total,0) amount_with_gst,0 tax_unknown
    FROM invoices i LEFT JOIN users u ON u.id=COALESCE(${issuer},i.created_by) WHERE ${valid('invoices','i')}
    UNION ALL SELECT 'Quotation',q.id,q.quotation_number,q.customer_name,${quoteType},${tax('q')},'Quotation',
    COALESCE(${col('quotations','q','quotation_date')},DATE(CONVERT_TZ(q.created_at,'+00:00','+05:30'))),COALESCE(qu.full_name,'Not recorded'),'Creator (issue actor not recorded)',
    COALESCE(q.total_amount,0)-CASE WHEN ${tax('q')}=1 THEN COALESCE(q.gst_amount,0) ELSE 0 END,
    CASE WHEN ${tax('q')}=1 THEN COALESCE(q.gst_amount,0) ELSE 0 END,COALESCE(q.total_amount,0),0
    FROM quotations q LEFT JOIN users qu ON qu.id=q.created_by WHERE ${valid('quotations','q')}
    UNION ALL SELECT 'Credit Note',c.id,COALESCE(c.credit_number,c.reference),i.customer_name,${invoiceType},${tax('i')},'Credit Note',
    c.credit_date,COALESCE(cu.full_name,'Not recorded'),'Credit issuer',
    -c.amount+CASE WHEN ${tax('i')}=1 THEN ${creditTax} ELSE 0 END,
    -CASE WHEN ${tax('i')}=1 THEN ${creditTax} ELSE 0 END,-c.amount,
    CASE WHEN ${tax('i')}=1 THEN CASE WHEN JSON_VALID(c.snapshot_json) THEN CASE WHEN JSON_EXTRACT(c.snapshot_json,'$.gst_amount') IS NULL THEN 1 ELSE 0 END ELSE 1 END ELSE 0 END
    FROM customer_credit_notes c JOIN invoices i ON i.id=c.invoice_id LEFT JOIN users cu ON cu.id=c.recorded_by WHERE ${valid('invoices','i')}`;
}
function normalize(row) {
  return { ...row, customer_type: row.customer_type || 'Legacy / unspecified',
    gst_applicable: number(row.gst_applicable), amount_without_gst: number(row.amount_without_gst),
    gst_amount: number(row.gst_applicable) ? number(row.gst_amount) : 0,
    amount_with_gst: number(row.amount_with_gst), tax_unknown: number(row.tax_unknown),
    document_date: row.document_date instanceof Date ? row.document_date.toISOString().slice(0,10) : String(row.document_date || '').slice(0,10),
    month: row.document_date instanceof Date ? row.document_date.toISOString().slice(0,7) : String(row.document_date || '').slice(0,7) };
}
async function report(db, user, params = {}) {
  const actor = await access(db,user), filter = filters(params,actor.privileged);
  const sql = await source(db,actor), where = `FROM (${sql}) d WHERE ${filter.sql}`;
  const [[total]] = await db.query(`SELECT COUNT(*) count,COALESCE(SUM(d.amount_without_gst),0) amount_without_gst,
    COALESCE(SUM(d.gst_amount),0) gst_amount,COALESCE(SUM(d.amount_with_gst),0) amount_with_gst,
    COALESCE(SUM(d.tax_unknown),0) tax_unknown ${where}`,filter.args);
  const [groups] = await db.query(`SELECT d.gst_applicable,COUNT(*) count,COALESCE(SUM(d.amount_without_gst),0) amount_without_gst,
    COALESCE(SUM(d.gst_amount),0) gst_amount,COALESCE(SUM(d.amount_with_gst),0) amount_with_gst ${where} GROUP BY d.gst_applicable`,filter.args);
  const limit = params.download === '1' ? 10000 : Math.min(100,Math.max(1,Math.floor(Number(params.limit)||25)));
  if (params.download === '1' && number(total.count)>10000) fail('This export exceeds 10,000 documents. Narrow the date range or use CSV for all rows.',422);
  const offset=Math.max(0,Math.floor(Number(params.offset)||0));
  const [rows] = await db.query(`SELECT * ${where} ORDER BY d.document_date DESC,d.document_kind,d.document_id DESC LIMIT ? OFFSET ?`,[...filter.args,limit,offset]);
  return { view:filter.view,from:params.from||null,to:params.to||null,permissions:{non_gst:actor.privileged},
    count:number(total.count),summary:Object.fromEntries(Object.entries(total).map(([k,v])=>[k,number(v)])),
    groups:groups.map(normalize),rows:rows.map(normalize),limit,offset,
    definitions:['With GST = saved final document total. Without GST = saved final total minus saved GST. Non-GST tax is 0.',
      'Revenue excludes quotations and opening records. Credit notes reduce revenue on their credit date; cash refunds are not deducted twice.',
      'GST summary includes Commercial Tax Invoices and their credit notes only. Industrial and unspecified legacy types are excluded.',
      'Non-GST report includes issued quotations, invoices and credit notes. Never add quotation and invoice values together as revenue.',
      'Document dates are used; timestamp fallbacks are shown in Asia/Kolkata. Missing historical customer types and issue actors are not guessed.',
      'Legacy credits without a tax snapshot are flagged; their missing tax split needs review.'] };
}
const csvCell = v => '"'+String(typeof v==='string' && /^[\s]*[=+@-]/.test(v) ? "'"+v : v??'').replaceAll('"','""')+'"';
async function csv(db,user,params,res) {
  // Validate permissions and filters before writing response headers.
  const actor=await access(db,user),filter=filters(params,actor.privileged),sql=await source(db,actor);
  res.type('text/csv; charset=utf-8');res.setHeader('Content-Disposition',`attachment; filename="solar-billing-${filter.view}.csv"`);
  res.write('\uFEFF');res.write(['Report',filter.view,'From',params.from||'All','To',params.to||'All','Currency','INR'].map(csvCell).join(',')+'\r\n');
  res.write([...fields,'month'].map(csvCell).join(',')+'\r\n');
  for(let offset=0;!res.destroyed;offset+=1000){
    const[rows]=await db.query(`SELECT * FROM (${sql}) d WHERE ${filter.sql} ORDER BY d.document_date DESC,d.document_kind,d.document_id DESC LIMIT 1000 OFFSET ?`,[...filter.args,offset]);
    for(const raw of rows){const row=normalize(raw);if(!res.write([...fields,'month'].map(k=>csvCell(row[k])).join(',')+'\r\n'))await new Promise(resolve=>{const done=()=>{res.off('drain',done);res.off('close',done);resolve();};res.once('drain',done);res.once('close',done);});}
    if(rows.length<1000)break;
  }
  res.end();
}
function invoiceValues(row) {
  const applicable = Number(row.gst_applicable ?? 1) !== 0 && row.gst_mode !== 'none';
  const final = number(row.gross_total), gst = applicable ? number(row.gst_amount) : 0;
  return { ...row, gst_amount:gst, amount_without_gst:Math.round((final-gst)*100)/100,
    amount_with_gst:final, revenue_basis:'Original issued invoice value before credit notes; GST included where applicable',
    customer_type:row.customer_type || 'Legacy / unspecified' };
}
async function invoicePack(db, limit=5000) {
  const [columns] = await db.query('SHOW COLUMNS FROM invoices');
  const names = new Set(columns.map(c=>c.Field));
  const selected = ['id','invoice_number','customer_name','customer_type','document_type','gst_applicable','gst_mode','gst_amount','gross_total','amount_paid','balance_due','payment_status','due_date','created_at'].filter(c=>names.has(c));
  const conditions = ["LOWER(COALESCE(i.status,'')) NOT IN ('draft','cancelled','canceled','void')"];
  if(names.has('is_deleted'))conditions.push('COALESCE(i.is_deleted,0)=0');
  if(names.has('is_test'))conditions.push('COALESCE(i.is_test,0)=0');
  const [rows]=await db.query(`SELECT ${selected.map(c=>'i.'+c).join(',')} FROM invoices i WHERE ${conditions.join(' AND ')}${managerScope.linked(db,'i.lead_id')} ORDER BY i.created_at DESC LIMIT ?`,[limit]);
  return rows.map(invoiceValues);
}
module.exports={access,filters,source,normalize,report,csv,fields,invoiceValues,invoicePack};
