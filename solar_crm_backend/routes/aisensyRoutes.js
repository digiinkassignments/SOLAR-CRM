const router=require('express').Router(), service=require('../services/aisensy'),crypto=require('crypto');
router.use((req,res,next)=>Number(req.user.role_id)===1?next():res.status(403).json({success:false,message:'Only a company Admin can configure AiSensy.'}));
const wrap=fn=>async(req,res)=>{try{await service.ensure(req.db);await fn(req,res);}catch(e){if(!e.status)console.error('AiSensy settings:',e.code||e.name);res.status(e.status||503).json({success:false,message:e.status?e.message:'AiSensy settings unavailable. Please retry.'});}};
// Authenticated company Admin uploads only; paths never use a client filename.
const multer=require('multer'),path=require('path'),fs=require('fs/promises');
const imageUpload=multer({storage:multer.memoryStorage(),limits:{fileSize:5*1024*1024,files:1,fields:0},fileFilter:(req,file,cb)=>cb(null,['image/jpeg','image/png','image/webp'].includes(file.mimetype))}).single('image');
router.post('/media',(req,res)=>{
 imageUpload(req,res,async error=>{
  if(error)return res.status(400).json({success:false,message:'Upload one JPG, PNG or WebP image up to 5 MB.'});
  if(!req.file)return res.status(400).json({success:false,message:'Choose a JPG, PNG or WebP image up to 5 MB.'});
  try{
   const tenant=Number(req.clientInfo.id),host=req.hostname;
   if(!Number.isSafeInteger(tenant)||tenant<1||!/^([a-z0-9-]+\.)+(solops\.cloud|digiinksolutions\.com)$/.test(host))throw Error('Invalid tenant host');
   const sharp=require('sharp'),image=sharp(req.file.buffer,{limitInputPixels:25000000,animated:false});
   const meta=await image.metadata();if(!['jpeg','png','webp'].includes(meta.format)||meta.pages>1)throw Error('Unsupported image');
   const bytes=await image.rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).jpeg({quality:88}).toBuffer();
   const directory=path.join(__dirname,'../uploads/aisensy',String(tenant));await fs.mkdir(directory,{recursive:true});
   const filename=crypto.randomUUID()+'.jpg';await fs.writeFile(path.join(directory,filename),bytes,{flag:'wx'});
   res.status(201).json({success:true,data:{url:`https://${host}/uploads/aisensy/${tenant}/${filename}`,bytes:bytes.length}});
  }catch{return res.status(400).json({success:false,message:'Could not process image. Use a valid JPG, PNG or WebP under 25 megapixels on your company CRM domain.'});}
 });
});
router.get('/',wrap(async(req,res)=>{const row=await service.load(req.db);const [jobs]=await req.db.query("SELECT id,kind,lead_id,status,detail,created_at,attempted_at,JSON_UNQUOTE(JSON_EXTRACT(payload_json,'$._automation_name')) AS automation_name FROM crm_aisensy_jobs ORDER BY created_at DESC LIMIT 30");res.json({success:true,data:{...service.publicSettings(row),jobs}});}));
router.put('/',wrap(async(req,res)=>res.json({success:true,message:'AiSensy settings saved. New automations apply to future events; unchanged automations continue.',data:await service.save(req)})));
router.post('/test',wrap(async(req,res)=>{
 const row=await service.load(req.db);if(!row?.secret_encrypted || !row.config.consent_confirmed)throw Object.assign(new Error('Save the AiSensy key and recipient consent first. You can test before enabling automation.'),{status:400});
 if(req.body.consent!==true)throw Object.assign(new Error('Confirm this test recipient has opted in.'),{status:400});
 const requestId=req.body.request_id,kind=req.body.kind;if(!/^[0-9a-f-]{36}$/i.test(requestId||'')||!require('../services/aisensyAutomations').rules(row.config).some(r=>r.id===kind))throw Object.assign(new Error('Invalid test request.'),{status:400});
 const m=require('../services/aisensyAutomations').rules(row.config).find(r=>r.id===kind);if(!m?.campaign)throw Object.assign(new Error('Save a campaign mapping first.'),{status:400});
 const values=req.body.values||{};if(Object.values(values).some(v=>typeof v!=='string'||v.length>1000))throw Object.assign(new Error('Invalid sample values.'),{status:400});
 const body=service.payload(m,{...values,mobile_number:req.body.to});if(row.config.suppressed.includes(body.destination))throw Object.assign(new Error('This phone number is excluded from WhatsApp messages.'),{status:400});
 const id=crypto.createHash('sha256').update('test:'+req.user.id+':'+requestId).digest('hex');
 const [insert]=await req.db.query("INSERT IGNORE INTO crm_aisensy_jobs(id,kind,payload_json,version,status,attempted_at) VALUES(?, 'test',?,?,'sending',NOW())",[id,JSON.stringify(body),row.version]);
 if(!insert.affectedRows){const [[old]]=await req.db.query('SELECT status,detail FROM crm_aisensy_jobs WHERE id=?',[id]);return res.json({success:true,message:old.detail||'This test has already been submitted.',data:old});}
 let result;try{const {decrypt}=require('../utils/integrationSecurity');const key=decrypt(row.secret_encrypted,`${req.clientInfo.id}:aisensy`).api_key;result=await service.send(key,body);}catch{result={status:'failed',detail:'Key unavailable. Save the key again.'};}
 await req.db.query('UPDATE crm_aisensy_jobs SET status=?,detail=? WHERE id=?',[result.status,result.detail,id]);res.json({success:result.status==='accepted',message:result.detail,data:result});
}));
module.exports=router;
