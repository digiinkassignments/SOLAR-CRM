'use strict';
const router=require('express').Router();
const {verifyToken}=require('../middleware/authMiddleware');
const store=require('../services/solopsAi/store'),policy=require('../services/solopsAi/policy'),executor=require('../services/solopsAi/executor');
const registry=require('../services/solopsAi/registry'),provider=require('../services/solopsAi/provider'),workflows=require('../services/solopsAi/workflows');
router.use(verifyToken);
async function access(req){
 if(process.env.SOLOPS_AI_DISABLED==='1')policy.fail('SolOps AI is temporarily disabled. Normal CRM remains available.',503);
 if(!req.clientInfo?.id||Number(req.user.client_id)!==Number(req.clientInfo.id))policy.fail('Use your own company workspace.',403);
 const [[client]]=await require('../config/masterDb').masterDb.query('SELECT status,plan_id FROM clients WHERE id=?',[req.clientInfo.id]);
 if(!client||!['Active','Expiring Soon','Grace Period','Trial'].includes(client.status))policy.fail('An active company subscription is required.',403);
 const [[plan]]=await require('../config/masterDb').masterDb.query('SELECT * FROM plans WHERE id=?',[client.plan_id]);
 if(!plan)policy.fail('Your company plan could not be verified.',403);
 if(Object.hasOwn(plan,'has_ai')&&Number(plan.has_ai)!==1)policy.fail('SolOps AI is not included in your company plan.',403);
 const [[actor]]=await req.db.query('SELECT u.id,u.role_id,u.full_name,r.role_name,r.permissions FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id=? AND u.is_deleted=0 AND u.status=\'Active\'',[req.user.id]);
 if(!actor||Number(actor.role_id)!==Number(req.user.role_id))policy.fail('Your access changed. Sign in again.',401);
 req.portalRole=require('../services/portalRoles').portalRole(actor.role_name);
 req.user={...req.user,...actor,portal_role:req.portalRole};req.planFeatures=plan;
 if(!registry.ALL.includes(policy.role(req)))policy.fail('This account role is not enabled for SolOps AI.',403);
 await store.ensure(req.db);
}
router.use(async(req,res,next)=>{try{await access(req);next();}catch(e){res.status(e.status||503).json({success:false,message:e.status?e.message:'SolOps AI access could not be verified. Normal CRM is unaffected.'});}});
const rates=new Map();
router.use((req,res,next)=>{
 if(req.method==='GET')return next();const key=req.clientInfo.id+':'+req.user.id,now=Date.now(),rate=rates.get(key)||{start:now,n:0};
 if(now-rate.start>60000){rate.start=now;rate.n=0;}rates.set(key,rate);
 if(rates.size>5000)for(const[k,v]of rates)if(now-v.start>60000)rates.delete(k);
 if(++rate.n>30)return res.status(429).json({success:false,message:'Please wait a minute before another AI request.'});next();
});
const wrap=fn=>async(req,res)=>{try{res.json({success:true,data:await fn(req,res)});}catch(e){if(!res.headersSent)res.status(e.status||503).json({success:false,message:e.status?policy.redact(e.message):'SolOps AI is unavailable. Check the original record before repeating an action.'});}};
const enabled=async(req,res,next)=>{try{const cfg=await store.config(req.db);if(!cfg.enabled||!cfg.roles.includes(policy.role(req)))policy.fail('SolOps AI is disabled for your role.',403);next();}catch(e){res.status(e.status||503).json({success:false,message:e.status?e.message:'AI controls unavailable.'});}};
router.use('/attachments',enabled,require('./solopsAiAttachments'));
router.use('/artifacts',enabled,require('./solopsAiArtifacts'));
router.use('/branding',enabled,require('./solopsAiBranding'));
router.use(require('../services/solopsAi/localRecordImports').routes({enabled,wrap,store,executor,workflows}));
router.get('/settings',wrap(async req=>{
 const cfg=await store.config(req.db);let configured=false,model='';try{const p=provider.configuration();configured=true;model=p.model;}catch{}
 const [usage]=await req.db.query('SELECT day,user_id,requests,input_tokens,output_tokens FROM solops_ai_usage WHERE day=? AND user_id=?',[store.day(),Number(req.user.role_id)===1?0:req.user.id]);
 return {...cfg,configured,model,data_disclosure:provider.disclosureStatus(),can_configure:Number(req.user.role_id)===1,usage:usage[0]||null,categories_available:registry.CATEGORIES,roles_available:registry.ALL};
}));
router.put('/settings',wrap(store.saveConfig));
router.get('/knowledge',wrap(async req=>{await require('../services/solarChatbot').ensure(req.db);const [rows]=await req.db.query('SELECT id,title,content,active FROM solar_ai_knowledge ORDER BY updated_at DESC LIMIT 30');return rows;}));
router.put('/knowledge/:id',wrap(async req=>{
 if(Number(req.user.role_id)!==1)policy.fail('Only your company administrator can manage knowledge.',403);
 if(!policy.uuid(req.params.id)||typeof req.body.title!=='string'||!req.body.title.trim()||req.body.title.length>150||typeof req.body.content!=='string'||!req.body.content.trim()||req.body.content.length>4000)policy.fail('Enter a title and approved knowledge text within 4,000 characters.');
 await require('../services/solarChatbot').ensure(req.db);const c=await req.db.getConnection();try{await c.beginTransaction();const [rows]=await c.query('SELECT id,CHAR_LENGTH(content) n FROM solar_ai_knowledge FOR UPDATE');if((rows.length>=30&&!rows.some(r=>r.id===req.params.id))||rows.filter(r=>r.id!==req.params.id).reduce((n,r)=>n+Number(r.n),0)+req.body.content.length>30000)policy.fail('Keep knowledge within 30 entries and 30,000 characters.');await c.query('INSERT INTO solar_ai_knowledge(id,title,content,active,created_by) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE title=VALUES(title),content=VALUES(content),active=VALUES(active)',[req.params.id,policy.redact(req.body.title),policy.redact(req.body.content),req.body.active===false?0:1,req.user.id]);await c.commit();return {saved:true};}catch(e){await c.rollback();throw e;}finally{c.release();}
}));
router.delete('/knowledge/:id',wrap(async req=>{if(Number(req.user.role_id)!==1)policy.fail('Administrator access required.',403);await req.db.query('DELETE FROM solar_ai_knowledge WHERE id=?',[req.params.id]);return {removed:true};}));
router.post('/verify-provider',wrap(async req=>{if(Number(req.user.role_id)!==1)policy.fail('Administrator access required.',403);req.aiUsageDay=store.day();await store.reserve(req,await store.config(req.db),2);const result=await provider.verify();await store.usage(req,result.usage.input,result.usage.output);return result;}));
router.get('/tools',enabled,wrap(async req=>{
 const cfg=await store.config(req.db),tools=[];for(const name of Object.keys(registry.registry)){try{const t=await executor.resolve(req,name);policy.authorise(req,t,cfg);tools.push({name,description:t.description,category:t.category,risk:t.risk,parameters:t.parameters});}catch(e){if(!e.status)throw e;}}return tools;
}));
router.get('/conversations',enabled,wrap(store.list));
router.post('/conversations',enabled,wrap(store.create));
router.get('/conversations/:id',enabled,wrap(async req=>({...await store.detail(req,req.params.id),workflow:workflows.view(await workflows.current(req,req.params.id))})));
router.get('/conversations/:id/workflow',enabled,wrap(async req=>workflows.view(await workflows.current(req,req.params.id))));
router.post('/conversations/:id/workflow/cancel',enabled,wrap(req=>workflows.cancel(req,req.params.id)));
router.post('/conversations/:id/workflow/continue',enabled,wrap(async req=>{const results=[];for(let i=0;i<8;i++){const r=await workflows.next(req,req.params.id);if(!r)break;results.push(r);if(r.kind!=='data')break;}const result={text:'Review saved workflow progress. Each change still requires confirmation.',results,workflow:workflows.view(await workflows.current(req,req.params.id))};await store.append(req,req.params.id,require('node:crypto').randomUUID(),'assistant',result);return result;}));
router.patch('/conversations/:id',enabled,wrap(async req=>{await store.conversation(req,req.params.id);if(typeof req.body.title!=='string'||!req.body.title.trim()||req.body.title.length>150)policy.fail('Enter a title up to 150 characters.');await req.db.query('UPDATE solops_ai_conversations SET title=? WHERE id=? AND owner_id=?',[policy.redact(req.body.title.trim()),req.params.id,req.user.id]);return {renamed:true};}));
router.delete('/conversations/:id',enabled,wrap(req=>store.remove(req,req.params.id)));
router.post('/conversations/:id/messages',enabled,async(req,res)=>{
 const controller=new AbortController();res.on('close',()=>{if(!res.writableEnded)controller.abort();});
 const streaming=req.headers.accept==='text/event-stream';
 if(streaming){res.setHeader('Content-Type','text/event-stream');res.setHeader('Cache-Control','no-cache, no-transform');res.setHeader('X-Accel-Buffering','no');res.flushHeaders();}
 const emit=value=>{if(streaming&&!res.destroyed)res.write('data: '+JSON.stringify(value)+'\n\n');};
 const heartbeat=streaming?setInterval(()=>{if(!res.destroyed)res.write(': keepalive\n\n');},15000):null;
 try{provider.assertDisclosure();const result=await require('../services/solopsAi/agent').run(req,req.params.id,req.body,emit,controller.signal);if(streaming){emit({type:'result',data:result});res.end();}else res.json({success:true,data:result});}
 catch(e){const message=e.status?policy.redact(e.message):'SolOps AI could not finish. Review any completed actions in the original workspace.';if(streaming){emit({type:'error',message});res.end();}else res.status(e.status||503).json({success:false,message});}
 finally{if(heartbeat)clearInterval(heartbeat);}
});
router.post('/conversations/:id/actions/:action/confirm',enabled,wrap(async req=>{
 if(req.body.confirmed!==true)policy.fail('Review the preview and use the confirmation control.');
 const result=await executor.confirm(req,req.params.id,req.params.action,req.body.payload_hash,req.body.attested);
 await store.append(req,req.params.id,req.params.action,'assistant',{text:result.message,results:[result]});return result;
}));
router.post('/conversations/:id/actions/:action/cancel',enabled,wrap(async req=>{await store.conversation(req,req.params.id);const [r]=await req.db.query("UPDATE solops_ai_actions SET state='cancelled' WHERE id=? AND conversation_id=? AND owner_id=? AND state IN('draft','pending')",[req.params.action,req.params.id,req.user.id]);if(!r.affectedRows)policy.fail('Action is already processing, finished or unavailable.',409);return {cancelled:true};}));
router.post('/conversations/:id/actions/:action/fields',enabled,wrap(async req=>{
 await store.conversation(req,req.params.id);const old=await executor.publicAction(req,req.params.id,req.params.action);
 if(!['draft','pending'].includes(old.state)||Number(old.expires_ms)<Date.now())policy.fail('Draft is expired or already used.',409);
 if(!req.body.fields||typeof req.body.fields!=='object'||Array.isArray(req.body.fields))policy.fail('Provide the corrected form fields.');
 const supplied={...old.payload.args,...req.body.fields};
 if(req.body.fields.custom_fields)supplied.custom_fields={...old.payload.args.custom_fields,...req.body.fields.custom_fields};
 const result=await executor.prepare(req,req.params.id,old.tool_name,supplied);
 await workflows.replaceAction(req,req.params.id,old.id,result.id);
 await req.db.query("UPDATE solops_ai_actions SET state='cancelled' WHERE id=? AND owner_id=? AND state IN('draft','pending')",[old.id,req.user.id]);
 await store.append(req,req.params.id,result.id,'assistant',{text:'Review the updated action. Nothing has been saved.',results:[result]});return result;
}));
// Existing simulations are retained as owner-only read-only archives, never executed as agent instructions.
router.get('/legacy-history',enabled,wrap(async req=>{try{const [rows]=await req.db.query('SELECT id,customer_label,updated_at FROM solar_ai_chats WHERE owner_id=? ORDER BY updated_at DESC LIMIT 50',[req.user.id]);return rows;}catch(e){if(e.code==='ER_NO_SUCH_TABLE')return [];throw e;}}));
router.get('/legacy-history/:id',enabled,wrap(async req=>{if(!policy.uuid(req.params.id))policy.fail('Archive not found.',404);const [[row]]=await req.db.query('SELECT id,customer_label FROM solar_ai_chats WHERE id=? AND owner_id=?',[req.params.id,req.user.id]);if(!row)policy.fail('Archive not found.',404);const [messages]=await req.db.query('SELECT sender,body,created_at FROM solar_ai_messages WHERE chat_id=? ORDER BY id DESC LIMIT 50',[row.id]);return {chat:row,messages:policy.redact(messages.reverse())};}));
router.post('/conversations/:id/import/leads/preview',enabled,wrap(async req=>{
 await store.conversation(req,req.params.id);
 return require('../services/solopsAi/importAttachment').preview(req);
}));
router.post('/conversations/:id/import/leads/prepare',enabled,wrap(async req=>{
 await store.conversation(req,req.params.id);
 const checked=await require('../services/solopsAi/importAttachment').preview(req);
 if(checked.data.some(row=>row.error))policy.fail('Correct invalid rows before preparing the import.');
 if(await workflows.current(req,req.params.id))policy.fail('Finish or cancel the saved workflow before importing.',409);
 const result=await executor.prepare(req,req.params.id,'lead_attachment_import',req.body);
 await store.append(req,req.params.id,result.id,'assistant',{text:'Review this attached batch. Existing duplicates will be skipped. Nothing is imported until you confirm.',results:[result]});return result;
}));
module.exports=router;
