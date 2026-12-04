const router = require('express').Router();
const {verifyToken} = require('../middleware/authMiddleware');
const store = require('../services/crmAssistantStore');
const tools = require('../services/crmAssistantTools');
const read=require('../services/crmAssistantRead');
async function enrich(req,message,history,plan,data){
 data.request_context={message,plan};data.ai_fallback=!!plan.fallback_used;if(['bar','line','pie'].includes(plan.chart))data.chart=plan.chart;
 if(['report','aggregate','records','performance','lead_detail','leads','followups','team'].includes(data.kind)){try{const config=await store.config(req);data.analysis=await require('../services/crmAssistantProvider').analyze({...config,primary_model:config.model,model:plan.model_used||config.model},message,history,data);}catch(e){data.analysis_error=e.status?e.message:'AI analysis unavailable. Verified CRM data is shown below.';}}
 return data;
}
const help='I can create and search leads, look up your sales team, show sales reports and pending follow-ups, assign a lead and schedule a follow-up. Missing details are collected in chat and supported changes are saved through your current CRM permissions.';
const wrap=fn=>async(req,res)=>{if(res.destroyed){req.releaseAssistant?.();return}req.assistantExecuting=true;try{await fn(req,res);}catch(e){if(!e.status)console.error('CRM assistant failed:',e.code||e.name);res.status(e.status||503).json({success:false,message:e.status?e.message:'Assistant temporarily unavailable. Normal CRM screens remain available.'});}finally{req.releaseAssistant?.();}};
router.use(verifyToken);
// Recheck current role and tenant; a model or stale chat cannot grant permissions.
router.use(async(req,res,next)=>{try{
  if(req.user.client_id && Number(req.clientInfo?.id)!==Number(req.user.client_id)) return res.status(403).json({success:false,message:'Sign in to the correct company.'});
  const [[u]]=await req.db.query('SELECT id,role_id,status,is_deleted,full_name FROM users WHERE id=?',[req.user.id]);
  if(!u || u.is_deleted || String(u.status).toLowerCase()!=='active' || ![1,2,3].includes(Number(u.role_id))) return res.status(403).json({success:false,message:'CRM assistant is available to Admin, Manager and Sales roles.'});
  req.user={...req.user,...u};await store.ensure(req.db);next();
}catch(e){console.error('Assistant access check:',e.code||e.name);res.status(503).json({success:false,message:'Assistant access check unavailable.'});}});
const limits=new Map();
router.use((req,res,next)=>{
  if(req.method==='GET')return next();
  const key=store.tenant(req)+':'+req.user.id,now=Date.now();let r=limits.get(key);
  if(!r||now-r.start>60000){r={start:now,n:0};limits.set(key,r);}
  if(limits.size>5000)for(const[k,v]of limits)if(now-v.start>60000)limits.delete(k);
  if(++r.n>20)return res.status(429).json({success:false,message:'Please wait a minute before sending more assistant requests.'});next();
});
const activeAi=new Map();let activeAiTotal=0;
router.use((req,res,next)=>{if(!['/chat','/report','/preview','/confirm','/create-lead'].includes(req.path))return next();const key=store.tenant(req),count=activeAi.get(key)||0;if(count>=2||activeAiTotal>=8)return res.status(429).json({success:false,message:'Other assistant requests are still running. Please retry shortly.'});activeAi.set(key,count+1);activeAiTotal++;let released=false;const release=()=>{if(released)return;released=true;activeAiTotal--;const remaining=(activeAi.get(key)||1)-1;if(remaining)activeAi.set(key,remaining);else activeAi.delete(key)};req.releaseAssistant=release;res.once('finish',release);res.once('close',()=>{if(!req.assistantExecuting)release()});next()});
router.get('/capabilities',wrap(async(req,res)=>res.json({success:true,data:{operations:require('../services/crmAssistantActions').descriptions(req.user.role_id)}})));
router.get('/settings',wrap(async(req,res)=>{const c=await store.config(req);res.json({success:true,data:{enabled:c.enabled,configured:!!c.key,provider:'Gemini',model:Number(req.user.role_id)===1?c.model:undefined,can_configure:Number(req.user.role_id)===1}});}));
router.put('/settings',wrap(async(req,res)=>{if(Number(req.user.role_id)!==1)return res.status(403).json({success:false,message:'Only Admin can configure AI.'});await store.save(req);res.json({success:true,message:'AI settings saved securely.'});}));
router.use(async(req,res,next)=>{try{if(!(await store.config(req)).enabled)return res.status(503).json({success:false,message:'CRM assistant is disabled by your admin.'});next();}catch(e){res.status(503).json({success:false,message:'Assistant configuration unavailable.'});}});
router.post('/chat',wrap(async(req,res)=>{
  const message=req.body?.message;
  if(typeof message!=='string'||!message.trim()||message.length>2000)return res.status(400).json({success:false,message:'Enter a CRM request up to 2,000 characters.'});
  const history=Array.isArray(req.body.history)?req.body.history.filter(x=>typeof x==='string').slice(-6).map(x=>x.slice(0,1500)):[];
  const plan=await require('../services/crmAssistantPlanner').plan(message.trim(),history,{...await store.config(req),role:req.user.role_id});
  let data;
  if(plan.intent==='refuse')data={kind:'text',text:'I can help with CRM records, reports and workflows. General coding and unrelated requests are outside this assistant scope.'};
  else if(plan.intent==='help')data={kind:'text',text:plan.reply||help};
  else if(plan.intent==='clarify')data={kind:'text',text:plan.reply||'Please specify the lead name or LD code, salesperson, or report date range.'};
  else if(plan.intent==='search_leads')data={kind:'leads',text:'Accessible leads · first 10 matches',...await tools.leads(req.db,req.user,plan.lead_query)};
  else if(plan.intent==='team')data={kind:'team',text:'Active salespeople in your allowed scope (up to 30)',rows:await tools.team(req.db,req.user,plan.employee_query)};
  else if(plan.intent==='followups')data={kind:'followups',text:'Scheduled pending follow-ups · IST',...await tools.followups(req.db,req.user,plan.from,plan.to)};
  else if(['create_lead','crm_action','assign','followup','status','remark'].includes(plan.intent))data=await require('../services/crmAssistantActions').conversation(req,plan,req.body.request_id||require('crypto').randomUUID());
  else if(plan.intent==='crm_query')data=await read.query(req,plan);
  else if(plan.intent==='lead_detail')data=await read.detail(req,plan.lead_query);
  else if(plan.intent==='performance')data=await read.performance(req,plan);
  else if(plan.intent==='sales_report'){
    let owner=null;if(plan.employee_query){owner=await read.resolveOwner(req,plan.employee_query);if(owner.kind)data=owner;}
    if(!data)data=await tools.sales(req.db,req.user,plan.basis,plan.from,plan.to,owner?.id,plan.group_by);
  }
  else {
    const matches=await tools.leads(req.db,req.user,plan.lead_query);
    data={kind:'draft',type:plan.intent,text:'Select the exact records and review the details. Nothing has been saved yet.',leads:matches.rows,more_leads:matches.more,employees:plan.intent==='assign'?await tools.team(req.db,req.user,plan.employee_query):[],draft:{date:plan.date,time:plan.time,note:plan.note,next_action:plan.next_action,status:plan.status},lead_query:plan.lead_query,employee_query:plan.employee_query};
  }
  res.json({success:true,data:await enrich(req,message.trim(),history,plan,data)});
}));
router.post('/report',wrap(async(req,res)=>{
 const b=req.body||{},plan={basis:b.basis,from:b.from,to:b.to,group_by:b.group_by,chart:b.chart,employee_query:String(b.employee_query||'').slice(0,150)};
 let owner;if(plan.employee_query){owner=await read.resolveOwner(req,plan.employee_query);if(owner.kind)return res.json({success:true,data:owner});}
 const data=await tools.sales(req.db,req.user,plan.basis,plan.from,plan.to,owner?.id,plan.group_by);
 res.json({success:true,data:await enrich(req,String(b.message||'Analyze this sales report').slice(0,2000),[],plan,data)});
}));
router.post('/lookup',wrap(async(req,res)=>res.json({success:true,data:{leads:(await tools.leads(req.db,req.user,String(req.body.lead_query||'').slice(0,150))).rows,employees:await tools.team(req.db,req.user,String(req.body.employee_query||'').slice(0,150))}})));
router.post('/create-lead',wrap(async(req,res)=>res.json({success:true,data:await require('../services/crmAssistantCreate').create(req,req.body||{})})));
router.post('/preview',wrap(async(req,res)=>res.json({success:true,data:await tools.preview(req,req.body||{})})));
router.post('/confirm',wrap(async(req,res)=>res.json({success:true,data:await tools.confirm(req,req.body?.id)})));
module.exports=router;
