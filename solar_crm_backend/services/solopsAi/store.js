'use strict';
const {randomUUID} = require('node:crypto');
const {fail,uuid,redact} = require('./policy');
const {ALL,CATEGORIES} = require('./registry');
const ready=new WeakMap();
async function ensure(db,options={}){
 if(!ready.has(db))ready.set(db,(async()=>{

  await require('./schema').ensure(db,require('./schema').definitions,options);
 })().catch(e=>{ready.delete(db);throw e;}));return ready.get(db);
}
const parse=v=>typeof v==='string'?JSON.parse(v):v;
const defaults=()=>({enabled:false,read_only:true,actions:false,roles:ALL,categories:CATEGORIES,daily_limit:50,user_daily_limit:25,voice:true});
async function config(db){await ensure(db);const [[row]]=await db.query('SELECT config_json,version FROM solops_ai_settings WHERE id=1');return {...defaults(),...(row?parse(row.config_json):{}),version:row?.version||0};}
async function saveConfig(req){
 if(Number(req.user.role_id)!==1)fail('Only the company administrator can configure SolOps AI.',403);
 const b=req.body||{},old=await config(req.db),value={...old};delete value.version;
 if(Object.keys(b).some(k=>!['enabled','read_only','actions','roles','categories','daily_limit','user_daily_limit','voice','version'].includes(k)))fail('Unsupported AI control. Provider configuration comes from the backend environment.');
 for(const k of ['enabled','read_only','actions','voice'])if(b[k]!==undefined){if(typeof b[k]!=='boolean')fail('Choose Yes or No for '+k);value[k]=b[k];}
 for(const [k,max] of [['daily_limit',500],['user_daily_limit',100]])if(b[k]!==undefined){if(!Number.isInteger(b[k])||b[k]<1||b[k]>max)fail('Invalid '+k);value[k]=b[k];}
 for(const [k,allowed] of [['roles',ALL],['categories',CATEGORIES]])if(b[k]!==undefined){if(!Array.isArray(b[k])||b[k].some(v=>!allowed.includes(v)))fail('Invalid '+k);value[k]=[...new Set(b[k])];}
 if(old.version===0){if(b.version!==0)fail('Refresh AI controls.',409);try{await req.db.query('INSERT INTO solops_ai_settings(id,config_json,updated_by) VALUES(1,?,?)',[JSON.stringify(value),req.user.id]);}catch(e){if(e.code==='ER_DUP_ENTRY')fail('AI controls changed; refresh.',409);throw e;}}
 else{const [r]=await req.db.query('UPDATE solops_ai_settings SET config_json=?,version=version+1,updated_by=? WHERE id=1 AND version=?',[JSON.stringify(value),req.user.id,b.version]);if(!r.affectedRows)fail('AI controls changed; refresh.',409);}
 return config(req.db);
}
async function conversation(req,id,db=req.db,lock=false){
 if(!uuid(id))fail('Invalid conversation.',404);
 const [[row]]=await db.query('SELECT * FROM solops_ai_conversations WHERE id=? AND owner_id=?'+(lock?' FOR UPDATE':''),[id,req.user.id]);
 if(!row)fail('Conversation not found.',404);
 return {...row,context:parse(row.context_json)};
}
async function create(req){const id=randomUUID();await req.db.query('INSERT INTO solops_ai_conversations(id,owner_id,title,context_json,summary) VALUES(?,?,?, ?,?)',[id,req.user.id,'New conversation','{}','']);return {id,title:'New conversation'};}
async function list(req){
 const q=String(req.query.search||'').trim().slice(0,100),page=Math.max(0,Math.min(1000,Number(req.query.page)||0));
 const offset=Math.max(0,Math.min(30000,Number(req.query.offset)||page*30)),like='%'+q.replace(/[\\%_]/g,'\\$&')+'%';
 const [rows]=await req.db.query("SELECT c.id,c.title,c.updated_at FROM solops_ai_conversations c WHERE c.owner_id=? AND (c.title LIKE ? OR EXISTS(SELECT 1 FROM solops_ai_messages m WHERE m.conversation_id=c.id AND JSON_UNQUOTE(JSON_EXTRACT(m.content_json,'$.text')) LIKE ?)) ORDER BY c.updated_at DESC,c.id LIMIT 30 OFFSET ?",[req.user.id,like,like,offset]);return rows;
}
async function detail(req,id){
 const chat=await conversation(req,id),before=Number(req.query.before)||Number.MAX_SAFE_INTEGER;
 const [rows]=await req.db.query('SELECT id,role,content_json,created_at FROM solops_ai_messages WHERE conversation_id=? AND id<? ORDER BY id DESC LIMIT 50',[id,before]);
 // Do not replay old business facts or confirmations after access revocation. Retain safe text audit of own conversation.
 const [actions]=await req.db.query('SELECT id,state,expires_ms FROM solops_ai_actions WHERE conversation_id=? AND owner_id=?',[id,req.user.id]);
 const states=new Map(actions.map(a=>[a.id,a]));
 const cfg=await config(req.db),{authorise}=require('./policy');
 const messages=rows.reverse().map(r=>{
  const content=parse(r.content_json);
  if(Array.isArray(content.results))content.results=content.results.map(result=>{
   const tool=require('./registry').registry[result.tool];
   if(tool){try{authorise(req,tool,cfg);}catch{return {kind:'error',tool:result.tool,message:'This historical result is no longer available with your current AI access.'};}}
   if(['confirmation','fields'].includes(result.kind)&&result.id){const a=states.get(result.id);if(!a||!['pending','draft'].includes(a.state)||Number(a.expires_ms)<Date.now())return {kind:'already_executed',tool:result.tool,message:'This preview is '+(a?.state||'unavailable')+(a&&Number(a.expires_ms)<Date.now()?' / expired':'')+'. Prepare a fresh action if needed; completed changes are never replayed.'};}
   return result;
  });
  return {...r,content,content_json:undefined};
 });
 return {id:chat.id,title:chat.title,context:chat.context,revision:chat.revision,messages,more:rows.length===50};
}
async function append(req,id,requestId,role,content){
 await req.db.query('INSERT INTO solops_ai_messages(conversation_id,request_id,role,content_json) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE id=id',[id,requestId,role,JSON.stringify(redact(content))]);
 await req.db.query('UPDATE solops_ai_conversations SET updated_at=CURRENT_TIMESTAMP WHERE id=? AND owner_id=?',[id,req.user.id]);
}
async function remove(req,id){
 const c=await req.db.getConnection();try{await c.beginTransaction();await conversation(req,id,c,true);
 const [[active]]=await c.query("SELECT id FROM solops_ai_runs WHERE conversation_id=? AND state='running' AND updated_at>DATE_SUB(NOW(),INTERVAL 3 MINUTE) LIMIT 1",[id]);if(active)fail('Stop or finish the active request before deleting.',409);
 const [actions]=await c.query("SELECT id,state FROM solops_ai_actions WHERE conversation_id=? AND owner_id=? FOR UPDATE",[id,req.user.id]);
 if(actions.some(action=>action.state==='executing'))fail('Wait for the executing operation before deleting this conversation.',409);
 try{await c.query('DELETE FROM solops_ai_workflows WHERE conversation_id=? AND owner_id=?',[id,req.user.id]);}catch(error){if(error.code!=='ER_NO_SUCH_TABLE')throw error;}
 await c.query("UPDATE solops_ai_actions SET state='cancelled',payload_json=JSON_OBJECT() WHERE conversation_id=? AND owner_id=? AND state IN ('pending','draft')",[id,req.user.id]);
 await c.query('DELETE FROM solops_ai_messages WHERE conversation_id=?',[id]);await c.query('DELETE FROM solops_ai_runs WHERE conversation_id=? AND owner_id=?',[id,req.user.id]);await c.query('DELETE FROM solops_ai_conversations WHERE id=? AND owner_id=?',[id,req.user.id]);await c.commit();
 }catch(e){await c.rollback();throw e;}finally{c.release();}return {deleted:true};
}
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
async function reserve(req,cfg,cost=1){
 const usageDay=req.aiUsageDay||day();req.aiUsageDay=usageDay;
 if(!Number.isInteger(cost)||cost<1||cost>2)fail('Invalid usage reservation.',400);
 const c=await req.db.getConnection();try{await c.beginTransaction();
 // Common row serialises the company quota across users/processes; row zero is the company aggregate.
 for(const id of [0,req.user.id])await c.query('INSERT IGNORE INTO solops_ai_usage(day,user_id) VALUES(?,?)',[usageDay,id]);
 const [rows]=await c.query('SELECT * FROM solops_ai_usage WHERE day=? AND user_id IN(0,?) ORDER BY user_id FOR UPDATE',[usageDay,req.user.id]);
 if(rows.some(r=>Number(r.requests)+cost>(Number(r.user_id)===0?cfg.daily_limit:cfg.user_daily_limit)))fail('Daily SolOps AI request limit reached. Ordinary CRM remains available.',429);
 await c.query('UPDATE solops_ai_usage SET requests=requests+? WHERE day=? AND user_id IN(0,?)',[cost,usageDay,req.user.id]);await c.commit();
 }catch(e){await c.rollback();throw e;}finally{c.release();}
}
async function usage(req,input,output){await req.db.query('UPDATE solops_ai_usage SET input_tokens=input_tokens+?,output_tokens=output_tokens+? WHERE day=? AND user_id IN(0,?)',[Math.min(1000000,Math.max(0,input||0)),Math.min(1000000,Math.max(0,output||0)),req.aiUsageDay||day(),req.user.id]);}
async function audit(req,chat,tool,state,details,action){await req.db.query('INSERT INTO solops_ai_executions(id,conversation_id,actor_id,tool_name,action_id,state,details_json) VALUES(?,?,?,?,?,?,?)',[randomUUID(),chat,req.user.id,tool,action||null,state,JSON.stringify(redact({tenant_id:req.clientInfo.id,correlation_id:action||req.aiCorrelation||null,...details}))]);}
module.exports={ensure,parse,config,saveConfig,conversation,create,list,detail,append,remove,reserve,usage,audit,day};
