'use strict';
// Fixed local CRM target. URLs/methods can only originate in the checked registry.
const http = require('node:http');
const {fail} = require('./policy');
async function dispatch(req, tool, args, signal) {
  if(tool.variants){const variant=tool.variants[args[tool.variantArgument]];if(!Object.hasOwn(tool.variants,args[tool.variantArgument])||!variant)fail('Choose a registered operation variant.');tool={...tool,...variant};}
  const parts = tool.path.split('/').map(part => part.startsWith(':') ? encodeURIComponent(String(args[part.slice(1)])) : part);
  const path = parts.join('/');
  if (!path.startsWith('/api/') || path.includes('..') || /[?#\\]/.test(path) || /\/api\/(solops-ai|assistant|superadmin|auth)(\/|$)/.test(path)) fail('Invalid registered CRM path.');
  const port = Number(req.socket?.localPort || process.env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) fail('CRM transport unavailable.',503);
  const query = new URLSearchParams();
  for (const key of tool.query || []) if (args[key] !== undefined) query.set(key,String(args[key]));
  let body = tool.body ? Object.fromEntries(tool.body.filter(k => args[k] !== undefined).map(k => [k,args[k]])) : {};
  Object.assign(body, tool.fixed || {});
  if(tool.finalBody)body=await require('./finalAccess').body(req,tool,args,body);
  if(tool.name==='purchase_order_save'&&args.operation==='update'&&body.items)body.total_amount=require('../procurementTotals')(body.items);
  if(tool.name==='survey_complete'){
    // The source completion form replaces photos. Preserve only evidence already
    // recorded on this survey; the model cannot submit or invent an upload path.
    const [[survey]]=await req.db.query('SELECT photos FROM site_surveys WHERE id=?',[args.id]);
    if(survey?.photos){try{const photos=typeof survey.photos==='string'?JSON.parse(survey.photos):survey.photos;if(Array.isArray(photos))body.photos=photos;}catch{fail('Existing survey evidence could not be read. Review the survey before completing.',409);}}
  }
  if(tool.idempotency&&req.aiExecutionId)body.request_key=req.aiExecutionId;
  const serialized=tool.method==='GET'?undefined:JSON.stringify(body);
  const headers = {'Content-Type':'application/json',Authorization:req.headers.authorization,Host:req.headers.host,'User-Agent':'SolOps-AI','X-Solops-AI-Execution':req.aiExecutionId || 'read'};
  if(serialized!==undefined)headers['Content-Length']=Buffer.byteLength(serialized);
  if (req.headers.origin) headers.Origin=req.headers.origin;
  const response = await new Promise((resolve,reject) => {
    const request = http.request({hostname:'127.0.0.1',port,path:path+(query.size?'?'+query:''),method:tool.method,headers,signal:signal ? AbortSignal.any([signal,AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000)},res=>{
      let bytes=0,text='';res.setEncoding('utf8');
      res.on('data',chunk=>{bytes+=Buffer.byteLength(chunk);if(bytes>524288){request.destroy(Error('Bounded CRM response exceeded'));return;}text+=chunk;});
      res.on('end',()=>resolve({status:res.statusCode,text}));res.on('error',reject);
    });request.on('error',reject);request.end(serialized);
  });
  let data;try{data=JSON.parse(response.text);}catch{if(response.status>=400&&response.status<500)fail('The CRM denied this operation. Review your access or the selected source record.',response.status);fail('CRM response unavailable. Open the source workspace to verify.',502);}
  if (response.status<200 || response.status>=300 || data.success===false) fail(response.status<500 ? String(data.message||'The CRM rejected this action.').slice(0,500) : 'The CRM could not verify this operation. Check its source record.', response.status>=400?response.status:400);
  return tool.project ? tool.project(data) : data;
}
module.exports={dispatch};
