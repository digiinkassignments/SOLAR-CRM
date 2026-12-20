'use strict';
// Local attachment actions only. No declarations or file rows go to Gemini.
const policy=require('./policy'),transport=require('./transport');
const customerFields={...Object.fromEntries(Object.entries(require('./importAttachment').fields).filter(([k])=>!['required_kw','remark','next_action','next_follow_up_date','next_follow_up_time'].includes(k))),notes:{type:'string',maxLength:2000}};
const customerSchema={type:'object',properties:{rows:{type:'array',minItems:1,maxItems:100,items:{type:'object',properties:customerFields,required:['customer_name','mobile_number','solar_requirement'],additionalProperties:false}}},required:['rows'],additionalProperties:false};
function stockSchema(registry){const properties=registry.stock_item_create.parameters.properties;return {type:'object',properties:{items:{type:'array',minItems:1,maxItems:25,items:{type:'object',properties,required:['category_id','name','unit','unit_price','gst_rate','min_stock_level','reorder_level','current_stock'],additionalProperties:false}}},required:['items'],additionalProperties:false};}
function register({write,registry}){
 write('customer_attachment_import','Import a locally reviewed attached customer batch through the existing duplicate-aware transactional customer importer. Never declared to Gemini.','customers','POST','/api/customers/bulk-import',customerSchema.properties,['rows'],{roles:['admin','manager','finance'],localOnly:true,idempotency:true});
 const props=registry.stock_item_create.parameters.properties;
 write('stock_attachment_row_create','Create one explicitly reviewed attached inventory row using the existing catalog and FIFO opening service. Never declared to Gemini; no automatic row retries.','stock','POST','/api/stock/items',props,stockSchema(registry).properties.items.items.required,{roles:['admin','manager','finance'],localOnly:true});
}
async function customerPreview(req){
 if(!['admin','manager','finance'].includes(policy.role(req)))policy.fail('Customer import is not available for this role.',403);policy.validate(customerSchema,req.body);
 const result=await transport.dispatch(req,{name:'customer_attachment_preview',path:'/api/customers/bulk-import/preview',method:'POST',body:['rows']},req.body);
 const rows=result.data.rows.map((row,index)=>({row:index+1,error:row.error||null,duplicate:!!row.duplicate}));
 for(let index=0;index<req.body.rows.length;index++){
  const assigned=req.body.rows[index].assigned_to;
  if(Number(req.user.role_id)===2||assigned){const [[valid]]=await req.db.query("SELECT id FROM users WHERE id=? AND role_id=3 AND is_deleted=0 AND LOWER(status)='active'"+(Number(req.user.role_id)===2?' AND manager_id=?':''),Number(req.user.role_id)===2?[assigned||0,req.user.id]:[assigned]);if(!valid)rows[index].error='Choose an active salesperson in your permitted team.';}
 }
 return {data:rows,duplicate_count:result.data.duplicate_count||0,mode:'customers',financial_import:false};
}
async function stockPreview(req){
 if(!['admin','manager','finance'].includes(policy.role(req)))policy.fail('Inventory import is not available for this role.',403);policy.validate(stockSchema(require('./registry').registry),req.body);
 const seen=new Set(),data=[];
 for(const [index,item]of req.body.items.entries()){
  let error=null;const [[category]]=await req.db.query('SELECT id FROM stock_categories WHERE id=?',[item.category_id]);if(!category)error='Choose an existing category ID.';
  for(const [field,value]of [['item_code',item.item_code],['barcode',item.barcode]])if(value){const key=field+':'+value;if(seen.has(key))error='Repeated '+field+' in this file.';seen.add(key);const [[existing]]=await req.db.query('SELECT id FROM stock_items WHERE '+field+'=? LIMIT 1',[value]);if(existing)error='Existing '+field+' must be edited from its record; imports never update or reactivate it.';}
  if(!String(item.unit).trim())error='Enter the actual unit.';data.push({row:index+1,error,duplicate:false});
 }
 return {data,duplicate_count:0,mode:'stock',one_row_per_confirmation:true};
}
function routes({enabled,wrap,store,executor,workflows}){
 const router=require('express').Router();
 for(const target of ['customers','stock']){
  const preview=target==='customers'?customerPreview:stockPreview;
  router.post('/conversations/:id/import/'+target+'/preview',enabled,wrap(async req=>{await store.conversation(req,req.params.id);return preview(req);}));
  router.post('/conversations/:id/import/'+target+'/prepare',enabled,wrap(async req=>{
   await store.conversation(req,req.params.id);const checked=await preview(req);if(checked.data.some(row=>row.error))policy.fail('Correct invalid rows before preparing the import.');
   if(await workflows.current(req,req.params.id))policy.fail('Finish or cancel the saved workflow before importing.',409);
   if(target==='stock'&&req.body.items.length!==1)policy.fail('Prepare exactly one inventory row at a time.');
   const result=await executor.prepare(req,req.params.id,target==='customers'?'customer_attachment_import':'stock_attachment_row_create',target==='customers'?req.body:req.body.items[0]);
   await store.append(req,req.params.id,result.id,'assistant',{text:target==='customers'?'Review this attached customer batch. Existing duplicates will be skipped. Confirm to import.':'Review this inventory row and its explicit opening quantity. Confirming creates the item and its source FIFO entry. No other rows are executed.',results:[result]});return result;
  }));
 }
 return router;
}
async function access(req,tool,args){if(tool.name==='stock_attachment_row_create'){const result=await stockPreview({...req,body:{items:[args]}});if(result.data.some(row=>row.error))policy.fail(result.data.find(row=>row.error).error,409);}}
module.exports={register,routes,access,customerFields,customerSchema,stockSchema,customerPreview,stockPreview};
