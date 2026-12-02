const router = require('express').Router();
const crypto = require('crypto');
const {verifyToken} = require('../middleware/authMiddleware');
const {authorizeRoles} = require('../middleware/roleMiddleware');
const ready = new WeakMap();
const defaults = {enabled:true,title:'Start your solar journey',description:'Share your details and our solar team will contact you.',thank_you:'Thank you! Our solar team will contact you shortly.',fields:['email','city','state','solar_requirement','required_kw','address','note']};
const optionalFields = new Set(defaults.fields);
const fail = (message,status=400)=>{throw Object.assign(new Error(message),{status});};
const wrap = fn => async(req,res)=>{try{if(!req.clientInfo?.id)fail('Open your company enquiry link.',404);if(!['Active','Trial'].includes(req.clientInfo.status))fail('This company is not accepting enquiries right now.',403);await ensure(req.db);await fn(req,res);}catch(e){if(!e.status)console.error('Public enquiry failed:',e.code||e.name);res.status(e.status||500).json({success:false,message:e.status?e.message:'Unable to save your enquiry. Please try again.'});}};
async function ensure(db){
 if(!ready.has(db))ready.set(db,(async()=>{
  await require('../services/leadActivityEvents').prepare(db);
  await db.query('CREATE TABLE IF NOT EXISTS crm_public_enquiry_settings (id TINYINT PRIMARY KEY,config JSON NOT NULL,updated_by INT NULL,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)');
  await db.query('CREATE TABLE IF NOT EXISTS crm_public_enquiry_settings_audit (id BIGINT AUTO_INCREMENT PRIMARY KEY,old_config JSON,new_config JSON,changed_by INT NOT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
  await db.query("CREATE TABLE IF NOT EXISTS crm_integration_events (id BIGINT AUTO_INCREMENT PRIMARY KEY,provider VARCHAR(32) NOT NULL,external_id VARCHAR(191) NOT NULL,event_type VARCHAR(50) NOT NULL,status VARCHAR(40) NOT NULL,lead_id INT NULL,detail VARCHAR(500) NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY provider_external(provider,external_id))");
 })().catch(e=>{ready.delete(db);throw e;}));await ready.get(db);
}
async function config(db){const [[row]]=await db.query('SELECT config FROM crm_public_enquiry_settings WHERE id=1');let value=row?.config||{};if(typeof value==='string')value=JSON.parse(value);return {...defaults,...value};}
const secret=()=>{if(!process.env.JWT_SECRET)throw Error('Signing unavailable');return process.env.JWT_SECRET;};
function signature(payload){return crypto.createHmac('sha256',secret()).update(payload).digest('hex');}
function issue(tenant){const payload=Buffer.from(JSON.stringify({tenant,time:Date.now(),id:crypto.randomUUID()})).toString('base64url');return payload+'.'+signature(payload);}
function verify(token,tenant){const [payload,sig]=String(token||'').split('.');const expected=signature(payload||'');if(!sig||sig.length!==expected.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(expected)))fail('Reload the form and try again.');let value;try{value=JSON.parse(Buffer.from(payload,'base64url').toString());}catch{fail('Reload the form and try again.');}if(value.tenant!==tenant||Date.now()-value.time>86400000||value.time>Date.now()+60000)fail('This form expired. Reload and try again.');return value.id;}
const traffic=new Map();
function limit(req){const key=req.clientInfo.id+':'+req.ip;const now=Date.now();let item=traffic.get(key);if(!item||now-item.at>900000){item={at:now,count:0};traffic.set(key,item);}if(++item.count>10)fail('Too many enquiries. Please try again in 15 minutes.',429);if(traffic.size>10000)for(const[k,v]of traffic)if(now-v.at>900000)traffic.delete(k);}
router.get('/manage',verifyToken,authorizeRoles(1),wrap(async(req,res)=>{res.json({success:true,data:await config(req.db)});}));
router.put('/manage',verifyToken,authorizeRoles(1),wrap(async(req,res)=>{
 const old=await config(req.db);const b=req.body;
 if(typeof b.enabled!=='boolean')fail('Choose whether the enquiry form is enabled.');
 const text=(key,max)=>{const v=String(b[key]||'').trim();if(!v||v.length>max)fail(`Enter a valid ${key.replaceAll('_',' ')} (up to ${max} characters).`);return v;};
 const next={enabled:b.enabled,title:text('title',100),description:text('description',400),thank_you:text('thank_you',300),fields:[...new Set(Array.isArray(b.fields)?b.fields:[])].filter(f=>optionalFields.has(f))};
 const c=await req.db.getConnection();try{await c.beginTransaction();await c.query('INSERT INTO crm_public_enquiry_settings(id,config,updated_by) VALUES (1,?,?) ON DUPLICATE KEY UPDATE config=VALUES(config),updated_by=VALUES(updated_by)',[JSON.stringify(next),req.user.id]);await c.query('INSERT INTO crm_public_enquiry_settings_audit(old_config,new_config,changed_by) VALUES (?,?,?)',[JSON.stringify(old),JSON.stringify(next),req.user.id]);await c.commit();}catch(e){await c.rollback();throw e;}finally{c.release();}res.json({success:true,data:next});
}));
router.get('/',wrap(async(req,res)=>{const c=await config(req.db);if(!c.enabled)fail('Enquiries are currently paused. Please contact the company.',404);res.set('Cache-Control','no-store');res.json({success:true,data:{...c,company_name:req.clientInfo.business_name||'Solar team',form_token:issue(req.clientInfo.id)}});}));
router.post('/',wrap(async(req,res)=>{
 const c=await config(req.db);if(!c.enabled)fail('Enquiries are currently paused.',403);
 if(req.headers.origin&&req.headers.origin!==`https://${req.headers.host}`&&!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.origin))fail('Open the enquiry form on this company website.',403);
 limit(req);const id=verify(req.body.form_token,req.clientInfo.id);
 if(req.body.website)fail('Unable to submit this form.');if(req.body.consent!==true)fail('Please consent to being contacted about this enquiry.');
 const text=(key,max,required=false)=>{const v=String(req.body[key]||'').trim();if((required&&!v)||v.length>max)fail(`Enter a valid ${key.replaceAll('_',' ')}.`);return v;};
 const fields={customer_name:text('customer_name',120,true),mobile_number:require('../services/duplicateRecords').normalize(text('mobile_number',20,true))};
 if(fields.customer_name.length<2)fail('Enter your full name.');
 for(const key of c.fields)fields[key]=text(key,key==='note'||key==='address'?1000:120);
 if(fields.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email))fail('Enter a valid email address.');
 if(fields.solar_requirement&&!['Residential','Commercial','Industrial'].includes(fields.solar_requirement))fail('Choose a customer type.');
 if(fields.required_kw&&(!Number.isFinite(Number(fields.required_kw))||Number(fields.required_kw)<=0||Number(fields.required_kw)>100000))fail('Enter a positive system capacity.');
 const note=['Enquiry from company QR / shared link.',fields.note,fields.address&&`Address: ${fields.address}`,fields.solar_requirement&&`Customer type: ${fields.solar_requirement}`,fields.required_kw&&`Requested capacity: ${fields.required_kw} kW`].filter(Boolean).join('\n');
 await require('../services/automaticLeadIntake').receive(req,'website','public-enquiry:'+id,fields,note);
 res.json({success:true,message:c.thank_you});
}));
module.exports=router;
