'use strict';
// Real JWT + persisted sessionGuard + AI tenant/subscription/config gates.
// Synthetic bytes stay on localhost and are removed individually after testing.
module.exports=async({db,seed,ok,api,sign,tokens,minted,plan,server,store,setCompanyStatus})=>{
 const fs=require('node:fs/promises'),path=require('node:path');
 await require('../../services/solopsAi/attachmentSchema').ensure(db);
 await require('../../services/customerWorkspace').ensure(db);
 await seed('customers',{id:1992,customer_name:'QA Private Evidence',mobile_number:'9876500192',status:'Active'});
 const origin=`http://127.0.0.1:${server.address().port}/api/solops-ai/attachments/customer/1992`;
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
 const files=[],brandingFiles=[];
 async function request(kind,token=tokens[1]){const headers=token?{Authorization:'Bearer '+token,Host:'qa.solops.cloud'}:{};let body;if(kind==='POST'){body=new FormData();body.append('file',new Blob([png]),'qa-session-evidence.png');body.append('category','document');}const r=await fetch(origin+(kind==='DOWNLOAD'?'/'+files[0].id:''),{method:kind==='DOWNLOAD'?'GET':kind,headers,body});return r;}
 const setConfig=async change=>{const cfg=await store.config(db);const response=await api('/settings','PUT',{version:cfg.version,...change});ok(response.status===200,'Attachment security fixture config update accepted');};
 try{
  const upload=await request('POST');const saved=await upload.json();ok(upload.status===201&&saved.data.id,'Real persisted session uploads private evidence');
  const [[file]]=await db.query('SELECT id,stored_name FROM solops_ai_attachments WHERE id=?',[saved.data.id]);files.push(file);
  const list=await request('GET');ok(list.status===200&&list.headers.get('cache-control').includes('no-store'),'Real session evidence list stays private');
  const download=await request('DOWNLOAD');ok(download.status===200&&download.headers.get('x-content-type-options')==='nosniff'&&Buffer.from(await download.arrayBuffer()).equals(png),'Authenticated private download returns exact synthetic bytes');
  for(const kind of ['GET','POST','DOWNLOAD'])ok((await request(kind,'')).status===401,'Evidence '+kind+' denies missing session');
  const revoked=await sign();await db.query('UPDATE login_sessions SET ended_ms=? WHERE id=?',[Date.now(),minted.get(revoked).sid]);
  for(const kind of ['GET','POST','DOWNLOAD'])ok((await request(kind,revoked)).status===401,'Evidence '+kind+' denies revoked persisted session');
  const tenant=await sign(1,1,99);for(const kind of ['GET','POST','DOWNLOAD'])ok((await request(kind,tenant)).status===403,'Evidence '+kind+' denies cross-tenant JWT');
  plan.has_ai=0;for(const kind of ['GET','POST','DOWNLOAD'])ok((await request(kind)).status===403,'Evidence '+kind+' denies subscription removal');plan.has_ai=1;
  setCompanyStatus('Suspended');for(const kind of ['GET','POST','DOWNLOAD'])ok((await request(kind)).status===403,'Evidence '+kind+' denies suspended company');setCompanyStatus('Active');
  await setConfig({read_only:true});ok((await request('POST')).status===403,'AI readonly blocks evidence writes');ok((await request('GET')).status===200&&(await request('DOWNLOAD')).status===200,'AI readonly retains authorized private reads');await setConfig({read_only:false});
  await setConfig({actions:false});ok((await request('POST')).status===403,'Disabled AI actions block evidence upload');await setConfig({actions:true});
  const categories=(await store.config(db)).categories;await setConfig({categories:categories.filter(x=>x!=='customers')});for(const kind of ['GET','POST','DOWNLOAD'])ok((await request(kind)).status===403,'Evidence '+kind+' denies disabled module');await setConfig({categories});
  await db.query('UPDATE users SET role_id=2 WHERE id=1');for(const kind of ['GET','POST','DOWNLOAD'])ok((await request(kind)).status===401,'Evidence '+kind+' denies changed role session');await db.query('UPDATE users SET role_id=1 WHERE id=1');
  await db.query("UPDATE users SET status='Inactive' WHERE id=1");for(const kind of ['GET','POST','DOWNLOAD'])ok((await request(kind)).status===401,'Evidence '+kind+' denies inactive actor');await db.query("UPDATE users SET status='Active' WHERE id=1");
  ok((await request('GET',tokens[3])).status===403,'Source customer evidence role restriction retained');
  const artifactOrigin=origin.replace('/attachments/customer/1992','/artifacts');
  const artifact=(route,token=tokens[1])=>fetch(artifactOrigin+route,{headers:{Authorization:'Bearer '+token,Host:'qa.solops.cloud'}});
  const csv=await artifact('/customer_csv/1992');ok(csv.status===200&&csv.headers.get('cache-control').includes('no-store')&&csv.headers.get('content-type').includes('csv'),'Real-session source customer CSV proxy succeeds');ok((await csv.text()).includes('QA Private Evidence'),'Source CSV contains actual isolated customer record');
  ok((await artifact('/customer_csv/1992',tokens[3])).status===403,'Local download retains source role restriction');
  ok((await artifact('/customer_csv/1992',revoked)).status===401,'Local download denies revoked actual session');ok((await artifact('/customer_csv/1992',tenant)).status===403,'Local download denies wrong-tenant JWT');
  plan.has_reports=0;ok((await artifact('/report_pack/0?pack=executive')).status===403,'Report download enforces report subscription');plan.has_reports=1;
  ok((await artifact('/survey_document/1?documentId=../2')).status===400,'Download rejects document path substitution');ok((await artifact('/unknown/1')).status===404,'Download rejects unregistered route');
  await require('../../services/auditLedger').ensure(db);
  await db.query('INSERT INTO crm_audit_events(request_id,occurred_ms,actor_id,actor_name,actor_role,module,action,method,route,outcome) VALUES(?,?,?,?,?,?,?,?,?,?)',[require('node:crypto').randomUUID(),Date.now(),1,'=QA audit formula','Super Admin','QA','Synthetic audit export','GET','/local-qa','Success']);
  const audit=await artifact('/audit_events/0');ok(audit.status===200&&audit.headers.get('cache-control').includes('no-store'),'Actual source audit CSV downloads privately');ok((await audit.text()).includes("\"'=QA audit formula\""),'Source audit CSV neutralizes spreadsheet formula prefix');
  // Source read fixture, not a claim of trigger capture coverage.
  await db.query('CREATE TABLE IF NOT EXISTS crm_audit_rows(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,request_id CHAR(36),occurred_ms BIGINT NOT NULL,actor_id BIGINT,actor_name VARCHAR(160),actor_role VARCHAR(100),table_name VARCHAR(128) NOT NULL,operation VARCHAR(16) NOT NULL,record_key VARCHAR(500),database_user VARCHAR(200),connection_id BIGINT,old_values JSON,new_values JSON,changed_fields JSON)');
  await db.query('INSERT INTO crm_audit_rows(occurred_ms,actor_id,actor_name,actor_role,table_name,operation,record_key,old_values,new_values,changed_fields) VALUES(?,?,?,?,?,?,?,?,?,?)',[Date.now(),1,'=QA row formula','Super Admin','leads','UPDATE','1991','{}','{}','[]']);
  const changes=await artifact('/audit_changes/0');ok(changes.status===200&&changes.headers.get('cache-control').includes('no-store'),'Actual source record-change CSV downloads privately');ok((await changes.text()).includes("\"'=QA row formula\""),'Source record-change CSV neutralizes formula prefix');
  ok((await artifact('/audit_events/0',tokens[2])).status===403&&(await artifact('/audit_changes/0',tokens[2])).status===403,'Manager cannot download administrator audit exports');
  const report=(body,token=tokens[1])=>fetch(artifactOrigin+'/report_query',{method:'POST',headers:{Authorization:'Bearer '+token,Host:'qa.solops.cloud','Content-Type':'application/json'},body:JSON.stringify(body)});
  const full=await report({dataset:'leads',mode:'records'});ok(full.status===200&&full.headers.get('cache-control').includes('no-store'),'Actual source full-report POST download succeeds');const fullBody=await full.json();ok(JSON.stringify(fullBody).includes('QA Auth Lead'),'Full source report contains actual isolated source lead');
  ok((await report({dataset:'leads',mode:'records'},tokens[3])).status===403,'Full report download enforces role');plan.has_reports=0;ok((await report({dataset:'leads',mode:'records'})).status===403,'Full report download enforces subscription');plan.has_reports=1;
  ok((await report({url:'http://127.0.0.1/forbidden',dataset:'leads',mode:'records'})).status===400,'Full report rejects model/body URL fields');
  const validImage=await require('sharp')({create:{width:1,height:1,channels:3,background:'#e07020'}}).png().toBuffer();
  async function branding(kind,bytes=validImage,token=tokens[1],consent=true){const body=new FormData();body.append('file',new Blob([bytes],{type:'image/png'}),'synthetic-brand.png');const target=new URL(artifactOrigin.replace('/artifacts','/branding')+'/'+kind+(kind==='marketing_image'&&consent?'?public=1':''));const encoded=new Request(target,{method:'POST',body});const payload=Buffer.from(await encoded.arrayBuffer());return new Promise((resolve,reject)=>{const call=require('node:http').request({hostname:target.hostname,port:target.port,path:target.pathname+target.search,method:'POST',headers:{Authorization:'Bearer '+token,Host:'qa.solops.cloud','Content-Type':encoded.headers.get('content-type'),'Content-Length':payload.length}},r=>{const chunks=[];r.on('data',c=>chunks.push(c));r.on('end',()=>resolve({status:r.statusCode,body:JSON.parse(Buffer.concat(chunks))}));});call.on('error',reject);call.end(payload);});}
  for(const [kind,folder]of [['profile_photo','profiles'],['company_logo','company']]){const r=await branding(kind);const [[row]]=await db.query(kind==='profile_photo'?'SELECT profile_image AS name FROM users WHERE id=1':'SELECT company_logo AS name FROM settings ORDER BY id LIMIT 1');if(row?.name)brandingFiles.push([folder,row.name]);ok(r.status===200&&r.body.data?.updated===true,'Actual original source image processor applies '+kind);ok(!JSON.stringify(r.body).includes(row.name),'Branding response does not disclose stored image name');ok((await fs.stat(path.resolve(__dirname,'../../uploads',folder,row.name))).size>0,'Source reencoded branding file actually exists');}
  ok((await branding('marketing_image',validImage,tokens[1],false)).status===400,'Public campaign image requires explicit public-use confirmation');
  const marketing=await branding('marketing_image');ok(marketing.status===200&&marketing.body.data?.updated,'Actual source processes public campaign image '+JSON.stringify(marketing));
  const publicImage=new URL(marketing.body.data.public_image_url);ok(publicImage.hostname==='qa.solops.cloud'&&publicImage.pathname.startsWith('/uploads/aisensy/42/'),'Public image URL remains on the authenticated company host');
  const imageName=publicImage.pathname.split('/').pop();brandingFiles.push(['aisensy/42',imageName]);ok((await fs.stat(path.resolve(__dirname,'../../uploads/aisensy/42',imageName))).size>0,'Actual source creates reencoded campaign image');
  ok((await branding('company_logo',validImage,tokens[3])).status===403,'Non-administrator cannot replace company logo');
  ok((await branding('profile_photo',Buffer.from('%PDF-1.4 fake image'))).status===400,'Branding rejects non-image bytes');
  await setConfig({read_only:true});ok((await branding('profile_photo')).status===403,'AI readonly rejects source image replacement');await setConfig({read_only:false});
  await db.query("UPDATE customers SET status='Deleted' WHERE id=1992");ok((await request('DOWNLOAD')).status===404,'Deleted destination prevents private file retrieval');
 }finally{plan.has_ai=1;setCompanyStatus('Active');await db.query("UPDATE users SET role_id=1,status='Active' WHERE id=1");for(const file of files)await fs.unlink(path.resolve(__dirname,'../../private/ai-record-evidence/42',file.stored_name)).catch(()=>{});for(const [folder,name]of brandingFiles)if(/^[\w.-]+\.(webp|jpg)$/.test(name))await fs.unlink(path.resolve(__dirname,'../../uploads',folder,name)).catch(()=>{});}
};



