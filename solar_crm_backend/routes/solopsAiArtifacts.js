'use strict';
// User-initiated local downloads only. No bytes, paths or URLs go to Gemini.
const router=require('express').Router(),http=require('node:http');
const policy=require('../services/solopsAi/policy');
const definitions={
 customer_csv:{category:'customers',roles:['admin','manager','finance'],path:id=>`/api/customers/${id}/export?format=csv`,ext:'csv'},
 survey_document:{category:'surveys',roles:['admin','manager','sales','engineer'],path:(id,q)=>`/api/surveys/${id}/documents/${q.documentId}`,ext:'bin'},
 field_file:{category:'surveys',roles:['admin','manager','engineer'],path:id=>`/api/field-work/files/${id}`,ext:'bin'},
 report_pack:{category:'reports',roles:['admin','manager'],path:(_id,q)=>`/api/reports/pack?type=${q.pack||'executive'}`,ext:'json',feature:'has_reports'},
 audit_events:{category:'overview',roles:['admin'],path:(_id,q)=>'/api/audit/export?'+new URLSearchParams(Object.fromEntries(['from','to'].filter(key=>q[key]).map(key=>[key,q[key]]))),ext:'csv'},
 audit_changes:{category:'overview',roles:['admin'],path:(_id,q)=>'/api/audit/records/export?'+new URLSearchParams(Object.fromEntries(['from','to'].filter(key=>q[key]).map(key=>[key,q[key]]))),ext:'csv'},
 billing_csv:{category:'reports',roles:['admin','manager','finance'],path:(_id,q)=>'/api/reports/billing-tax/export?'+new URLSearchParams(Object.fromEntries(['view','from','to'].filter(key=>q[key]!==undefined&&q[key]!=='').map(key=>[key,q[key]]))),ext:'csv',feature:'has_reports'}
};
function target(type,id,query={}){
 const spec=definitions[type];if(!spec)policy.fail('Choose a supported CRM download.',404);
 if(!/^\d+$/.test(String(id))||!Number.isSafeInteger(Number(id))||Number(id)<(['report_pack','billing_csv','audit_events','audit_changes'].includes(type)?0:1))policy.fail('Choose an exact record ID.',400);
 if(type==='survey_document'&&(!/^\d+$/.test(String(query.documentId))||!Number.isSafeInteger(Number(query.documentId))||Number(query.documentId)<1))policy.fail('Choose an exact survey document ID.',400);
 if(type==='report_pack'&&query.pack!==undefined&&!['executive','sales','projects','financial'].includes(query.pack))policy.fail('Choose a supported report pack.',400);
 if(['billing_csv','audit_events','audit_changes'].includes(type)){
  if(type==='billing_csv'&&query.view!==undefined&&!['revenue','gst','non-gst'].includes(query.view))policy.fail('Choose a supported billing view.',400);
  if(query.from||query.to){const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
   if(!date(query.from)||!date(query.to)||query.from>query.to||(Date.parse(query.to)-Date.parse(query.from))>366*86400000)policy.fail('Choose both dates within a valid one-year range.',400);
  }
 }
 return {...spec,path:spec.path(Number(id),query)};
}
async function download(req,spec){
 const port=Number(req.socket?.localPort||process.env.PORT||5000);if(!Number.isInteger(port)||port<1||port>65535)policy.fail('CRM download unavailable.',503);
 return new Promise((resolve,reject)=>{
  const body=spec.body===undefined?undefined:JSON.stringify(spec.body),headers={Authorization:req.headers.authorization,Host:req.headers.host,'User-Agent':'SolOps-AI-local-download'};
  if(body!==undefined){headers['Content-Type']='application/json';headers['Content-Length']=Buffer.byteLength(body);}
  const request=http.request({hostname:'127.0.0.1',port,path:spec.path,method:spec.method||'GET',headers,signal:AbortSignal.timeout(20000)},res=>{
   const chunks=[];let size=0;res.on('data',chunk=>{size+=chunk.length;if(size>8*1024*1024){request.destroy(Object.assign(Error('Download exceeds 8 MB. Use the original CRM export.'),{status:413}));return;}chunks.push(chunk);});
   res.on('error',reject);res.on('end',()=>{if(res.statusCode<200||res.statusCode>=300)return reject(Object.assign(Error('The source CRM did not authorize or produce this download. Open the original record to check its status.'),{status:res.statusCode>=400&&res.statusCode<500?res.statusCode:502}));resolve({bytes:Buffer.concat(chunks),mime:res.headers['content-type']||'application/octet-stream'});});
  });request.on('error',reject);request.end(body);
 });
}
router.post('/report_query',async(req,res)=>{
 try{
  const tool=require('../services/solopsAi/registry').registry.report_query;
  policy.authorise(req,tool,await require('../services/solopsAi/store').config(req.db));
  policy.validate(tool.parameters,req.body);
  const result=await download(req,{path:'/api/reports/explorer/export',method:'POST',body:req.body});
  res.set({'Content-Type':'application/json','Content-Disposition':'attachment; filename="crm-custom-report.json"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}).send(result.bytes);
 }catch(e){res.status(e.status||503).json({success:false,message:e.status?e.message:'Custom report export could not be verified. Narrow its filters or use Reports.'});}
});
router.get('/:type/:id',async(req,res)=>{
 try{
  const spec=target(req.params.type,req.params.id,req.query);
  policy.authorise(req,{name:'local_artifact_download',risk:'read',...spec},await require('../services/solopsAi/store').config(req.db));
  const result=await download(req,spec);
  // Never inline source HTML or execute a source-supplied filename.
  const allowed=/^(application\/(pdf|json|octet-stream)|text\/csv|image\/(jpeg|png|webp))(;|$)/i;
  res.set({'Content-Type':allowed.test(result.mime)?result.mime:'application/octet-stream','Content-Disposition':`attachment; filename="${req.params.type}-${Number(req.params.id)}.${spec.ext}"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
  res.send(result.bytes);
 }catch(e){res.status(e.status||503).json({success:false,message:e.status?e.message:'CRM download could not be verified. Try the original record.'});}
});
module.exports=router;module.exports.target=target;module.exports.download=download;
