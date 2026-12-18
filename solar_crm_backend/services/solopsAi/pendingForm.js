'use strict';
const policy=require('./policy'),store=require('./store');
const declaration={name:'pending_form',description:'Fill or cancel the current user-owned CRM draft. For fill, fields_json contains only newly supplied or corrected fields as a JSON object; previously validated values are retained locally. This never executes a write. A fresh exact confirmation is still required. Use cancel when the user abandons the current form.',parametersJsonSchema:{type:'object',properties:{operation:{type:'string',enum:['fill','cancel']},fields_json:{type:'string',maxLength:8000}},required:['operation'],additionalProperties:false}};
async function apply(req,chat,args,dispatch,signal){
 policy.validate(declaration.parametersJsonSchema,args);
 const conversation=await store.conversation(req,chat),executor=require('./executor');
 if(!conversation.context.pending_action)policy.fail('There is no current form to fill or cancel.',409);
 const row=await executor.publicAction(req,chat,conversation.context.pending_action);
 if(!['draft','pending'].includes(row.state)||Number(row.expires_ms)<=Date.now())policy.fail('This form is closed or expired. Prepare a new action.',409);
 if(args.operation==='cancel'){
  const [result]=await req.db.query("UPDATE solops_ai_actions SET state='cancelled' WHERE id=? AND owner_id=? AND conversation_id=? AND state IN ('draft','pending')",[row.id,req.user.id,chat]);
  if(!result.affectedRows)policy.fail('The form changed. Refresh before continuing.',409);
  await store.audit(req,chat,'pending_form','cancelled',{tool:row.tool_name});
  return {kind:'cancelled',tool:'pending_form',message:'The current form was cancelled. No business operation was performed.'};
 }
 let supplied;try{supplied=JSON.parse(args.fields_json);}catch{policy.fail('Provide the new field values as a JSON object.');}
 if(!supplied||typeof supplied!=='object'||Array.isArray(supplied)||Object.keys(supplied).some(k=>['__proto__','constructor','prototype'].includes(k)))policy.fail('Provide supported form fields only.');
 const merged={...row.payload.args,...supplied};
 if(supplied.custom_fields)merged.custom_fields={...row.payload.args.custom_fields,...supplied.custom_fields};
 return executor.prepare(req,chat,row.tool_name,merged,dispatch,signal);
}
module.exports={declaration,apply};
