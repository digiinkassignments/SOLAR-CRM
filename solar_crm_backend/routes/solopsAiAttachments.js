'use strict';
const express=require('express'),multer=require('multer'),fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {fail}=require('../services/solopsAi/policy');
const fileType=require('./surveyDocuments').fileType;
const root=path.resolve(__dirname,'../private/ai-record-evidence');
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:8*1024*1024,files:1,fields:1}}).single('file');
const categories=['document','site_photo','installation_photo','electricity_bill','identity_document','bank_document','sanction_letter'];
const targets={customer:'customers',project:'projects',loan:'solar_loans',subsidy:'subsidy_applications'};
// This gate runs again after upload parsing and on every list/download. An upload
// is evidence storage only: it never approves a document or advances a stage.
async function access(req){
 const [[actor]]=await req.db.query('SELECT u.role_id,u.status,u.is_deleted,r.role_name FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id=?',[req.user.id]);
 if(!actor||actor.status!=='Active'||actor.is_deleted||Number(actor.role_id)!==Number(req.user.role_id)||actor.role_name!==req.user.role_name)fail('Your access changed. Sign in again.',401);
 const cfg=await require('../services/solopsAi/store').config(req.db);
 const category={customer:'customers',project:'projects',loan:'loans',subsidy:'subsidy'}[req.params.type];
 if(category&&!cfg.categories.includes(category))fail('AI access to this module is disabled.',403);
 if(req.method==='POST'&&(!cfg.actions||cfg.read_only))fail('AI changes are disabled. Use the original evidence workspace if permitted.',403);
 const type=req.params.type,id=Number(req.params.id),role=Number(req.user.role_id);
 if(!Object.hasOwn(targets,type)||!/^\d+$/.test(req.params.id)||!Number.isSafeInteger(id)||id<1)fail('Record not found.',404);
 const tenant=Number(req.clientInfo?.id);if(!Number.isSafeInteger(tenant)||tenant<1||tenant!==Number(req.user.client_id))fail('Use your own company workspace.',403);
 if(type==='customer'&&role!==1)fail('Customer evidence is currently available to company administrators only.',403);
 if(type==='project'&&![1,2,4].includes(role))fail('Use your existing project evidence workspace for this role.',403);
 if(type==='loan'&&![1,2].includes(role)&&req.user.role_name!=='Application Manager')fail('Loan document access denied.',403);
 if(type==='subsidy'&&role!==1&&req.user.role_name!=='Application Manager')fail('Only Application Manager and Super Admin can manage subsidy evidence.',403);
 const deleted=type==='customer'?" AND LOWER(COALESCE(status,'')) NOT IN ('archived','deleted')":type==='project'?' AND is_deleted=0':'';
 const [[record]]=await req.db.query('SELECT * FROM `'+targets[type]+'` WHERE id=?'+deleted,[id]);
 if(!record)fail('Record not found.',404);
 if(type==='project'&&role!==1&&!await require('../services/field/workflow').resource(req.db,'project',id,req.user,false))fail('Project not found in your accessible work.',404);
 if(type==='loan'&&role===2){
  if(record.lead_id){if(!await require('../services/salesWorkflow').scopedLead(req.db,record.lead_id,req.user))fail('Loan not found in your sales team.',404);}
  else if(record.customer_id)await require('../services/customerWorkspace').accessibleCustomer(req.db,record.customer_id,req.user);
  else fail('Loan not found in your sales team.',404);
 }
 await require('../services/solopsAi/attachmentSchema').ensure(req.db);
 return path.join(root,String(tenant));
}
const wrap=fn=>async(req,res)=>{try{await fn(req,res);}catch(e){if(!res.headersSent)res.status(e.status||503).json({success:false,message:e.status?e.message:'Evidence could not be verified. Check the record before retrying.'});}};
const router=express.Router();
const activeUploads=new Map();let totalUploads=0;
function reserveUpload(req,res,next){const tenant=Number(req.clientInfo?.id),active=activeUploads.get(tenant)||0;if(active>=2||totalUploads>=8)return res.status(429).json({success:false,message:'Other evidence uploads are in progress. Wait before choosing another file.'});activeUploads.set(tenant,active+1);totalUploads++;let released=false;const release=()=>{if(released)return;released=true;totalUploads--;const n=(activeUploads.get(tenant)||1)-1;if(n)activeUploads.set(tenant,n);else activeUploads.delete(tenant);};res.once('finish',release);res.once('close',release);next();}
router.get('/:type/:id',wrap(async(req,res)=>{await access(req);const own=Number(req.user.role_id)===4?' AND uploaded_by=?':'';const [data]=await req.db.query('SELECT id,category,original_name,mime,size_bytes,created_at FROM solops_ai_attachments WHERE target_type=? AND target_id=?'+own+' ORDER BY created_at DESC,id LIMIT 100',[req.params.type,req.params.id,...(own?[req.user.id]:[])]);res.set('Cache-Control','private, no-store').json({success:true,data});}));
router.post('/:type/:id',reserveUpload,wrap(async(req,res)=>{
 await access(req);
 upload(req,res,error=>{if(error)return res.status(400).json({success:false,message:'Choose one photo or PDF up to 8 MB.'});
  wrap(async()=>{
   const directory=await access(req);if(!req.file?.size)fail('Choose a non-empty photo or PDF.');
   const category=req.body.category||'document';if(!categories.includes(category))fail('Choose an evidence category.');
   const type=fileType(req.file.buffer);if(!type||(/photo$/.test(category)&&type[0]==='pdf'))fail('Use an actual JPG, PNG or WebP photo; documents also accept PDF.');
   const sha=crypto.createHash('sha256').update(req.file.buffer).digest('hex'),c=await req.db.getConnection();let storedPath,committing=false;
   try{
    await c.beginTransaction();
    // Lock the actual destination so concurrent uploads enforce the same limit.
    const [[record]]=await c.query('SELECT id FROM `'+targets[req.params.type]+'` WHERE id=?'+(req.params.type==='customer'?" AND LOWER(COALESCE(status,'')) NOT IN ('archived','deleted')":req.params.type==='project'?' AND is_deleted=0':'')+' FOR UPDATE',[req.params.id]);if(!record)fail('Record no longer exists.',404);
    await access({params:req.params,user:req.user,clientInfo:req.clientInfo,db:c,method:req.method});
    const [[existing]]=await c.query('SELECT id,uploaded_by FROM solops_ai_attachments WHERE target_type=? AND target_id=? AND sha256=?',[req.params.type,req.params.id,sha]);
    if(existing){if(Number(req.user.role_id)===4&&Number(existing.uploaded_by)!==Number(req.user.id))fail('This evidence already exists. Ask your project coordinator to review its source record.',409);await c.rollback();return res.json({success:true,data:{id:existing.id,duplicate:true},message:'This file is already attached to the selected record.'});}
    const [[count]]=await c.query('SELECT COUNT(*) n FROM solops_ai_attachments WHERE target_type=? AND target_id=?',[req.params.type,req.params.id]);if(Number(count.n)>=100)fail('This record already contains 100 evidence files.');
    const id=crypto.randomUUID(),stored=id+'.'+type[0];await fs.mkdir(directory,{recursive:true,mode:0o700});storedPath=path.join(directory,stored);await fs.writeFile(storedPath,req.file.buffer,{flag:'wx',mode:0o600});
    await c.query('INSERT INTO solops_ai_attachments(id,target_type,target_id,category,stored_name,original_name,mime,size_bytes,sha256,uploaded_by) VALUES(?,?,?,?,?,?,?,?,?,?)',[id,req.params.type,req.params.id,category,stored,path.basename(req.file.originalname.replaceAll('\\','/')).replace(/[\r\n]/g,'').slice(0,255),type[1],req.file.size,sha,req.user.id]);
    committing=true;await c.commit();res.status(201).json({success:true,data:{id},message:'Evidence saved privately to the selected record. No status was changed.'});
   }catch(e){await c.rollback().catch(()=>{});if(storedPath&&!committing)await fs.unlink(storedPath).catch(()=>{});throw e;}finally{c.release();}
  })(req,res);
 });
}));
router.get('/:type/:id/:fileId',wrap(async(req,res)=>{const directory=await access(req);if(!/^[a-f0-9-]{36}$/.test(req.params.fileId))fail('File not found.',404);const [[file]]=await req.db.query('SELECT * FROM solops_ai_attachments WHERE id=? AND target_type=? AND target_id=?',[req.params.fileId,req.params.type,req.params.id]);if(!file||Number(req.user.role_id)===4&&Number(file.uploaded_by)!==Number(req.user.id)||! /^[a-f0-9-]{36}\.(pdf|png|jpg|webp)$/.test(file.stored_name))fail('File not found.',404);res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Type':file.mime});res.download(path.join(directory,file.stored_name),file.original_name,error=>{if(error&&!res.headersSent)res.status(404).json({success:false,message:'File not found.'});});}));
module.exports=router;
module.exports.access=access;
