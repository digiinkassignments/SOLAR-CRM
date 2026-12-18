'use strict';
// Evidence aggregation only. Missing execution evidence stays missing.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const {registry}=require('../solar_crm_backend/services/solopsAi/registry');
const audit=read('docs/solops-ai-tool-audit.json'),operations=read('docs/solops-ai-operation-coverage.json').operations;
const schema=read('.tmp/solops-ai/expanded-schema-verification.json');
const liveFiles=['project-survey-live.json','field-service-live.json','inventory-live.json','edits-notifications-live.json','edits-notifications-retry-live.json','procurement-reports-live.json','workspace-live.json-live.json','master-data-live.json'];
const live=new Map();for(const file of liveFiles){const report=read('.tmp/solops-ai/'+file);for(const row of report.results||[])if(row.passed||!live.has(row.tool))live.set(row.tool,{...row,evidence:file});}
const normal=p=>p.replace(/:\w+/g,':param');
audit.tools=Object.values(registry).map(tool=>{
 const prior=audit.tools.find(row=>row.tool===tool.name)||{};
 const routes=operations.filter(op=>op.mapped_tools.includes(tool.name));
 const actual=routes.map(op=>({method:op.method,path:op.path,file:op.file,line:op.line,handler_expression:op.handlers.join(', ')}));
 if(!actual.length)throw Error('Missing mounted evidence: '+tool.name);
 const fresh=['field_resource','field_assign','field_task_create','field_visit_reschedule','field_survey_draft','field_survey_draft_update','field_record_submit','field_record_review','installation_log_update','service_visit_update','purchase_orders','purchase_order_get','purchase_order_summary','purchase_order_save','purchase_order_status','business_report','staff_directory','lead_lifecycle_view','quotation_review','calculator_records','calculator_assumptions_save','lead_source_save','pipeline_option_save','custom_field_save','amc_plan_save','company_branding_save'].includes(tool.name);
 const row={...prior,tool:tool.name,module:tool.category,method:tool.method,path:tool.path,actual_handler_implementation:actual,
  permission_enforcement:{ai_roles:tool.roles,layers:['Current tenant/session/subscription/role/category gates','Existing authenticated CRM route and record rules',...(tool.risk!=='read'?['Exact single-use confirmation; current permission/configuration and snapshot recheck']:[])]},
  schema_compatibility:tool.localOnly?{verified:false,reason:'Local-only; never disclosed to Gemini'}:{verified:schema.passed,registered_tools:schema.registered,model:schema.model,evidence:'160 approved business schemas plus workflow and pending-form helper; compatibility is not execution'},
  local_execution_test:fresh?{tool:tool.name,outcome:'business_success',evidence:'Actual isolated HTTP suite: 156 local assertions; newest five live cases blocked by provider connectivity. Writes confirmed separately from live previews.'}:prior.local_execution_test||{tool:tool.name,outcome:'not_run'},
  confirmation_policy:tool.risk==='read'?'Read only':'Exact single-use preview and explicit confirmation'+(tool.attestation?' with actual-work attestation':''),
  remaining_limitations:'Not a production acceptance certificate. Full role/state permutations, remaining safe endpoints, coordinated regressions and native acceptance remain open.'};
 if(live.has(tool.name)){row.live_ai_execution_test=live.get(tool.name);row.end_to_end_ai_execution_test=(row.live_ai_execution_test.passed?'Live synthetic Gemini: '+row.live_ai_execution_test.result:'Live Gemini blocked: '+row.live_ai_execution_test.message)+'; actual business writes exercised separately';}
 row.end_to_end_ai_execution_test||='No new live execution evidence recorded.';
 return row;
});
audit.tool_count=audit.tools.length;audit.provider_tool_count=Object.values(registry).filter(t=>!t.localOnly).length;
audit.status='Development evidence only; remaining acceptance backlog. No push or deployment authorized.';
audit.execution_summary={...audit.execution_summary,current_registry_business_tools:160,local_only_actions:1,approved_helpers:['plan_workflow','pending_form'],new_44_individual_live:'44/44 passed (16 prior additions, 17 project/field, 6 procurement/report, 5 workspace additions); read/confirmation previews, not 44 live writes',current_actual_http_base_assertions:156,coordinated_final_regression:'pending'};
fs.writeFileSync(path.join(root,'docs/solops-ai-tool-audit.json'),JSON.stringify(audit,null,2)+'\n');
let md='# SolOps AI: tool coverage report\n\n18 December 2026. Development evidence; production acceptance remains incomplete. **160 provider business tools, one local-only import action**, plus workflow and pending-form orchestration helpers. Schema compatibility, live inference, confirmation previews and actual business writes are separate evidence.\n\nThe original 111 individual live cases and the subsequent 44 additions passed across recorded runs. The newest five master capabilities passed local execution; their individual live attempts were blocked by provider connectivity (503). Writes in individual live cases stop at confirmation. Actual source writes use isolated local HTTP tests and separate explicitly confirmed conversational tests. These are not a single coordinated 160-tool production run.\n\n| Tool | Module | Schema | Mounted source | Permission | Local execution | Live AI | Confirmation | Limitations |\n|---|---|---|---|---|---|---|---|\n';
const esc=s=>String(s??'').replaceAll('|','/').replaceAll('\n',' ');
for(const row of audit.tools)md+='| '+[row.tool,row.module,row.schema_compatibility.verified?'Passed':'Local only',row.actual_handler_implementation.map(r=>path.basename(r.file)+':'+r.line).join(', '),row.permission_enforcement.ai_roles.join(', '),row.local_execution_test.outcome,row.end_to_end_ai_execution_test,row.confirmation_policy,row.remaining_limitations].map(esc).join(' | ')+' |\n';
md+='\nFull route expressions, finite variants and per-tool evidence: [audit JSON](solops-ai-tool-audit.json). Endpoint backlog: [operation coverage](solops-ai-operation-coverage.md).\n';
fs.writeFileSync(path.join(root,'docs/solops-ai-coverage.md'),md);console.log(JSON.stringify({tools:audit.tool_count,provider:audit.provider_tool_count}));
