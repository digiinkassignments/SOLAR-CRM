import { homePath, portalRole, workspacePrefix } from './portalRoles.js';
export const normalizeSearch = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export function searchAccess(user, permission) {
  const role=Number(user?.role_id),portal=portalRole(user);
  if(role===1)return true;
  if(role>4&&!portal)return Array.isArray(user?.permissions)&&user.permissions.includes(permission);
  const base=portal==='finance'?['customers','quotations','invoices','stock','calculator','subsidies']:portal==='application-manager'?['projects','subsidies','loans']:role===2?['leads','customers','quotations','invoices','projects','stock','settings','calculator','reports','loans','subsidies','surveys']:role===3?['leads','customers','quotations','invoices','calculator','loans','subsidies','surveys']:role===4?['projects','surveys']:[];
  if(!base.includes(permission.split(':')[0]))return false;
  return !Array.isArray(user?.permissions)||user.permissions.includes(permission);
}
export function searchPath(user,path){const r=Number(user?.role_id);if(r===3)return `/sales${path}`;if(r===4)return `/engineer${path}`;return `${workspacePrefix(user)}${path}`;}
export function navigationEntries(user){
 const pages=[['Dashboard','Overview home',homePath(user)],['My profile','Account password photo',searchPath(user,'/profile')]];
 const add=(label,keywords,path,permission)=>{if(searchAccess(user,permission))pages.push([label,keywords,searchPath(user,path)]);};
 add('All leads','Contacts prospects sales pipeline','/leads','leads:view');add('Add lead','New create enquiry inquiry customer','/leads?create=true','leads:create');add('Today’s follow-ups','Call reminders tasks next action','/leads/today-followups','leads:view');
 if(Number(user?.role_id)===4)add('Site surveys','Survey inspection site visit schedule','/surveys','surveys:view');
 for(const [label,path,words] of [['Customers','customers','clients contacts'],['Quotations','quotations','quote proposal pricing estimate PDF'],['Invoices','invoices','billing payment credit note GST'],['Projects','projects','installation execution engineering site'],['Stock management','stock','inventory equipment material panels inverter'],['Loans','loans','bank finance application'],['Subsidy tracker','subsidies','government application PM Surya Ghar'],['Solar calculator','calculator','capacity savings generation rooftop'],['Reports','reports','analytics export performance'],['User management','users','employee staff team roles']])add(label,words,`/${path}`,`${path}:view`);
 for(const [label,tab,words] of [['General & Company',0,'company logo address GST tax bank branding'],['Integrations',10,'integration intigration meta facebook google ads whatsapp API token connect'],['Sales workflow',11,'timezone discount approval workflow'],['Pipeline stages',7,'status stage colour color'],['Lead sources',6,'source channels campaign'],['Custom fields',5,'form fields custom data'],['SMTP & Email',1,'mail email sender notification']])add(label,`Settings ${words}`,`/settings?tab=${tab}`,'settings:view');
 return pages.map(([title,keywords,path],i)=>({id:`page-${i}`,title,subtitle:path.includes('/settings')?'Settings section':'Page / action',keywords,path,kind:'Pages & actions'}));
}
export function recordSources(user){return [
 ['Leads','/leads','leads:view',r=>r.customer_name,r=>r.lead_code||r.mobile_number,r=>`/leads?view=${r.id}`],
 ['Customers','/customers','customers:view',r=>r.customer_name||r.name,r=>r.customer_code||r.phone||r.mobile_number,r=>`/customers/${r.id}`],
 ['Quotations','/quotations','quotations:view',r=>r.quotation_number,r=>r.customer_name,r=>r.public_token?`/quote/${r.public_token}`:`/quotations?edit=${r.id}`],
 ['Invoices','/invoices','invoices:view',r=>r.invoice_number||'Draft invoice',r=>r.customer_name,r=>r.public_token&&r.status!=='Draft'?`/invoice/${r.public_token}`:`/invoices?search=${encodeURIComponent(r.invoice_number||r.customer_name||'')}`],
 ['Projects','/projects','projects:view',r=>r.project_number||r.project_name,r=>r.customer_name||r.lead_name,r=>`/projects/${r.id}`],
 ['Site surveys','/surveys','surveys:view',r=>r.customer_name||r.lead_code,r=>[r.lead_code,r.engineer_name].filter(Boolean).join(' · '),r=>Number(user?.role_id)===4?`/surveys/${r.id}`:`/leads?view=${r.lead_id}`],
 ['People','/users','users:view',r=>r.full_name,r=>r.email||r.username,r=>`/users?search=${encodeURIComponent(r.full_name||r.username||'')}`],
 ['Stock','/stock/items','stock:view',r=>r.name||r.item_name,r=>r.item_code||r.sku,r=>`/stock/${r.id}`],
 ['Loans','/loans','loans:view',r=>r.customer_name||r.lead_customer_name||r.lead_name,r=>r.bank_name||r.portal_application_no,r=>`/subsidies/loans?search=${encodeURIComponent(r.customer_name||r.lead_name||'')}`],
 ['Subsidies','/subsidy/list','subsidies:view',r=>r.customer_name||r.lead_name,r=>r.application_number||r.status,r=>`/subsidies/${r.lead_id||r.id}`],
 ].filter(([, ,permission])=>searchAccess(user,permission)).map(([kind,url,permission,title,subtitle,path])=>({kind,url,permission,toResult:r=>{let target=path(r);if(!/^\/(quote|invoice)\//.test(target))target=searchPath(user,target);return {id:`${kind}-${r.id}`,title:title(r)||`${kind} #${r.id}`,subtitle:[subtitle(r),r.status].filter(Boolean).join(' · '),path:target,kind};}}));}
export function extractRows(response){let value=response?.data?.data; if(Array.isArray(value))return value;for(const key of ['rows','projects','loans','subsidies','users','items','data'])if(Array.isArray(value?.[key]))return value[key];return [];}
