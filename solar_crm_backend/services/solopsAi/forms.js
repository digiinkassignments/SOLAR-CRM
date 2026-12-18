'use strict';
const {fail,validate} = require('./policy');
const {registry}=require('./registry');
// The shared core schema comes from the actual lead handler/sales-workflow contract.
// Tenant custom fields are resolved from active field rows by the executor.
function fields(tool,args,user){
 let required=[...tool.parameters.required];
 if(tool.requiredByVariant)required.push(...(tool.requiredByVariant[args[tool.variantArgument]]||[]));
 if(tool.name==='lead_create'){
  if(Number(user.role_id)===2)required.push('assigned_to');
  if(args.interest_status==='Interested')required.push('required_kw');
 }
 if(['loan_create','loan_update'].includes(tool.name)){
  const stage=['Eligibility & Docs','Applied','Under Review','Sanctioned','Disbursed'].indexOf(args.loan_stage);
  if(stage>=1)required.push('bank_name','loan_amount_applied','applied_date','portal_application_no');
  if(stage>=3)required.push('sanctioned_amount','sanction_date','sanction_letter_url');
  if(stage>=4)required.push('disbursed_amount','disbursal_date');
 }
 if(tool.name==='lead_status'&&args.status==='On Hold')required.push('revisit_date','revisit_time');
 if(tool.name==='solar_calculate')required.push({bill:'monthly_bill',units:'monthly_units',roof:'roof_area_sqft'}[args.calc_mode]||'calc_mode');
 return [...new Set(required)].filter(k=>args[k]===undefined||args[k]===null||args[k]==='').map(k=>({name:k,label:k.replaceAll('_',' '),schema:tool.parameters.properties[k]}));
}
function normalise(tool,input){
 const args={...input};
 for(const [k,schema] of Object.entries(tool.parameters.properties)){
  if(typeof args[k]==='string')args[k]=args[k].trim();
  if(schema.type==='number'||schema.type==='integer')if(typeof args[k]==='string'&&/^\d+(\.\d+)?$/.test(args[k]))args[k]=Number(args[k]);
 }
 if(['lead_create','lead_update','customer_update','customer_create'].includes(tool.name)){
  if(args.mobile_number){const phone=String(args.mobile_number).replace(/[\s()+-]/g,'').replace(/^91(?=\d{10}$)/,'');if(!/^[6-9]\d{9}$/.test(phone))fail('Enter a valid Indian mobile number.');args.mobile_number=phone;}
  if(args.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(args.email))fail('Enter a valid email address.');
 }
 for(const [k,schema]of Object.entries(tool.parameters.properties))if(args[k]&&schema.pattern==='^\\d{4}-\\d{2}-\\d{2}$'){
  const d=new Date(args[k]+'T00:00:00Z');if(Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==args[k])fail('Enter a valid calendar date for '+k);
 }
 validate(tool.parameters,args,'fields',true);return args;
}
function definition(name,input,user){const tool=registry[name];if(!tool)fail('Unknown registered operation.');const args=normalise(tool,input);return {args,missing:fields(tool,args,user)};}
module.exports={fields,normalise,definition};
