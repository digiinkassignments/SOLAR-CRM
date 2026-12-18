const fs=require('fs'),path=require('path'),test=require('node:test'),assert=require('node:assert/strict');
const {registry}=require('../services/solopsAi/registry');
const audit=require('../../docs/solops-ai-tool-audit.json');
test('all declared tools have concrete mounted source route evidence (not execution certification)',()=>{
 assert.equal(Object.keys(registry).length,audit.tools.length);
 for(const [name,tool]of Object.entries(registry)){
  const row=audit.tools.find(r=>r.tool===name);assert.ok(row,name);assert.equal(row.method,tool.method);assert.equal(row.path,tool.path);
  assert.ok(row.actual_handler_implementation.length,name+' must resolve a real handler');
  for(const route of row.actual_handler_implementation){const source=fs.readFileSync(path.resolve(__dirname,'../..',route.file),'utf8');assert.ok(source.split('\n')[route.line-1]?.includes('router.'),name+' line evidence');}
  assert.equal(typeof row.end_to_end_ai_execution_test,'string');if(row.live_ai_execution_test?.passed)assert.ok(['data','confirmation'].includes(row.live_ai_execution_test.result));
  assert.equal(row.local_execution_test.tool,name);
  assert.ok(['business_success','domain_rejection','not_run'].includes(row.local_execution_test.outcome));
 }
});
test('survey booking includes real location and reschedule inputs',()=>{
 const tool=registry.survey_book;assert.ok(tool.parameters.required.includes('landmark'));
 assert.ok(tool.body.includes('reschedule_reason'));assert.ok(tool.body.includes('google_maps_link'));
});
test('stage result dropdowns use existing CRM UI values',()=>{
 const startup=fs.readFileSync(path.resolve(__dirname,'../../solar_crm_frontend/src/pages/Admin/Projects/tabs/Commissioning.jsx'),'utf8');
 const final=fs.readFileSync(path.resolve(__dirname,'../../solar_crm_frontend/src/pages/Admin/Projects/tabs/FinalInspection.jsx'),'utf8');
 for(const value of registry.startup_save.parameters.properties.overall_result.enum)assert.ok(startup.includes('value="'+value+'"'),value);
 for(const value of registry.final_check_save.parameters.properties.inspection_status.enum)assert.ok(final.includes('value="'+value+'"'),value);
});
test('calendar declarations respect existing portal and engineer middleware restrictions',()=>{
 for(const name of ['employee_lookup','calendar_schedule','meeting_create','meeting_get','meeting_update','meeting_cancel','field_task_get','task_checklist'])assert.deepEqual(registry[name].roles,['admin','manager','sales'],name);
 assert.equal(registry.field_task_update.snapshot,undefined);assert.ok(registry.field_task_update.roles.includes('engineer'));
});
test('loan evidence and lifecycle dropdowns support existing actual workflow',()=>{
 for(const name of ['loan_create','loan_update']){
 const props=registry[name].parameters.properties;
 assert.deepEqual(props.loan_stage.enum,['Eligibility & Docs','Applied','Under Review','Sanctioned','Disbursed']);
 for(const field of ['applied_date','sanction_date','sanction_letter_url','disbursal_date'])assert.ok(props[field],name+':'+field);
 }
});
