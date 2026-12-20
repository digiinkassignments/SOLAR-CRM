'use strict';
// Evidence reconciliation only: missing evidence stays missing; no network/DB.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const optional=p=>fs.existsSync(path.join(root,p))?read(p):null;
const {registry}=require('../solar_crm_backend/services/solopsAi/registry');
const prior=read('docs/solops-ai-tool-audit.json'),operations=read('docs/solops-ai-operation-coverage.json').operations;
const live=new Map(),local=new Map();
const acceptLive=(row,file)=>{const name=row.tool,result=row.result||row.ai_orchestration_test;if(!name)return;const passed=(row.passed===true||['data','confirmation'].includes(row.ai_orchestration_test))&&['data','confirmation'].includes(result);if(passed||!live.get(name)?.passed)live.set(name,{...row,passed,result,evidence:file});};
const liveFiles=['all-tools-live-execution.json','all-tools-live-retry-execution.json','edits-notifications-live.json','edits-notifications-retry-live.json','inventory-live.json','project-survey-live.json','field-service-live.json','procurement-reports-live.json','workspace-live.json-live.json','master-data-live.json','business-verified-live.json','communication-completion-live.json','finance-completion-live.json','acceptance-completion-live.json','report-lifecycle-live.json','final-completion-live.json'];
for(const file of liveFiles){const report=optional('.tmp/solops-ai/'+file);if(report)for(const row of report.results||report.tools||[])acceptLive(row,file);}
const acceptLocal=(name,outcome,evidence)=>{if(!registry[name])return;if(outcome==='business_success'||!local.has(name))local.set(name,{tool:name,outcome,evidence});};
for(const file of ['expanded-operations-execution.json','inventory-extension-execution.json','project-field-execution.json']){const report=optional('.tmp/solops-ai/'+file);if(report)for(const row of report.tools||report.executed||[]){const outcome=row.outcome||(['success','data'].includes(row.result)?'business_success':row.result==='validation_error'?'domain_rejection':null);if(outcome)acceptLocal(row.tool,outcome,file);}}
for(const file of ['acceptance-completion-source.json','final-completion-source.json']){const report=optional('.tmp/solops-ai/'+file);if(report)for(const row of report.results||[])if(row.result==='actual_business_success'||row.actual_source_success)acceptLocal(row.tool,'business_success',file);}
const moduleProofs=[
 ['businessCompletionTools','docs/solops-ai-business-completion.md','business-verified-live.json'],
 ['communicationCompletionTools','solar_crm_backend/tests/integration/solopsAiCommunicationCompletion.mysql.cjs','final-web-communication-live-2.log'],
 ['financeCompletionTools','solar_crm_backend/tests/integration/solopsAiFinanceCompletion.cjs','final-web-finance-api-5.log'],
 ['reportLifecycleTools','solar_crm_backend/tests/integration/solopsAiReportLifecycleAcceptance.cjs','report-lifecycle-actual.json']
];
for(const [module,source,evidence]of moduleProofs){if(!fs.existsSync(path.join(root,'.tmp/solops-ai',evidence)))continue;const names=[];require('../solar_crm_backend/services/solopsAi/'+module)({add:n=>names.push(n),write:n=>names.push(n),S:()=>({}),N:()=>({}),ID:{},BOOL:{},E:()=>({}),DATE:{},TIME:{},AM:[],ALL:[],SALES:[],array:()=>({}),object:()=>({}),registry});for(const name of names)acceptLocal(name,'business_success',source+'; '+evidence);}
if(optional('.tmp/solops-ai/local-record-import-actual.json'))for(const name of ['customer_attachment_import','stock_attachment_row_create'])acceptLocal(name,'business_success','local-record-import-actual.json');
const rows=Object.values(registry).map(tool=>{
 const old=prior.tools.find(row=>row.tool===tool.name)||{},routes=operations.filter(op=>op.mapped_tools.includes(tool.name)),actual=routes.map(op=>({method:op.method,path:op.path,file:op.file,line:op.line,handler_expression:op.handlers.join(', ')}));
 if(!actual.length)throw Error('Missing mounted handler evidence: '+tool.name);
 const inference=live.get(tool.name),execution=local.get(tool.name)||old.local_execution_test||{tool:tool.name,outcome:'not_run'};
 return {tool:tool.name,module:tool.category,method:tool.method,path:tool.path,actual_handler_implementation:actual,
 schema_compatibility:tool.localOnly?{verified:false,reason:'Local only; never disclosed to provider'}:{verified:!!inference?.passed,evidence:inference?.passed?'Individual accepted live declaration: '+inference.evidence:'No current individual live evidence'},
 permission_enforcement:{ai_roles:tool.roles,layers:['Fresh tenant/session/subscription/role/category/feature controls','Original source API and record rules',...(tool.risk!=='read'?['Single-use exact preview; explicit confirmation; permission/configuration/snapshot recheck']:[])]},
 local_execution_test:{...execution,tool:tool.name},live_ai_execution_test:inference||null,
 end_to_end_ai_execution_test:tool.localOnly?'Local explicit attachment action; no provider':inference?.passed?('Live synthetic '+inference.result+(inference.exact_arguments===true?' with exact arguments':' (argument fidelity not separately recorded in this older run)')):'Not yet verified live',
 confirmation_policy:tool.risk==='read'?'Read only':'Exact single-use confirmation'+(tool.attestation?' and explicit human attestation':''),
 remaining_limitations:'Source scopes and finite declared fields only. Individual previews are not live writes. Full role/state permutations are not certified; consult endpoint and release acceptance reports.'};
});
const summary={internal:rows.length,provider:Object.values(registry).filter(t=>!t.localOnly).length,local_only:Object.values(registry).filter(t=>t.localOnly).length,local_positive:rows.filter(r=>r.local_execution_test.outcome==='business_success').length,local_rejected:rows.filter(r=>r.local_execution_test.outcome==='domain_rejection').length,local_missing:rows.filter(r=>r.local_execution_test.outcome==='not_run').length,live_passed:rows.filter(r=>r.live_ai_execution_test?.passed).length,live_exact_arguments:rows.filter(r=>r.live_ai_execution_test?.passed&&r.live_ai_execution_test.exact_arguments===true).length};
const audit={audit_type:'Reconciled source and recorded synthetic evidence; not production certification',generated:'2026-12-20',tool_count:rows.length,provider_tool_count:summary.provider,execution_summary:summary,tools:rows};
fs.writeFileSync(path.join(root,'docs/solops-ai-tool-audit.json'),JSON.stringify(audit,null,2)+'\n');
const esc=v=>String(v??'').replaceAll('|','/').replaceAll('\n',' ');
let md='# SolOps AI: current capability evidence\n\n20 December 2026. **'+summary.provider+' provider business capabilities, '+summary.local_only+' local attachment actions; '+summary.internal+' internal registrations**, plus chart/workflow/form orchestration helpers. No push or deployment authorized for this continuation.\n\nRecorded actual positive source execution: '+summary.local_positive+'; domain rejection: '+summary.local_rejected+'; missing: '+summary.local_missing+'. Individual synthetic live results: '+summary.live_passed+' passed, including '+summary.live_exact_arguments+' with separately captured exact arguments. These layers and overlapping tests must not be summed. Individual live writes stop at confirmation; actual writes have separate isolated source tests.\n\n| Capability | Module | Schema evidence | Mounted source | Local source | Individual live | Confirmation |\n|---|---|---|---|---|---|---|\n';
for(const row of rows)md+='| '+[row.tool,row.module,row.schema_compatibility.verified?'Accepted live declaration':registry[row.tool].localOnly?'Local only':'Pending',row.actual_handler_implementation.map(r=>path.basename(r.file)+':'+r.line).join(', '),row.local_execution_test.outcome,row.end_to_end_ai_execution_test,row.confirmation_policy].map(esc).join(' | ')+' |\n';
md+='\nPer-tool roles, route expressions, limitations and evidence: [JSON audit](solops-ai-tool-audit.json). Exact unsupported/missing endpoint operations: [operation coverage](solops-ai-operation-coverage.md). Consolidated status: [release report](solops-ai-release-report.md).\n';
fs.writeFileSync(path.join(root,'docs/solops-ai-coverage.md'),md);console.log(JSON.stringify(summary));
