'use strict';
// The legacy loan detail route has no manager predicate. Enforce linked access before
// exposing a new grouped lookup, without broadening the source service's role rights.
module.exports=async function financeAccess(req,tool,args){
 if(tool.name!=='loan_workspace'||args.view==='summary')return;
 const fail=()=>{throw Object.assign(new Error('Loan not found in your accessible records.'),{status:404});};
 const column=args.view==='lead'?'lead_id':'project_id',id=args.view==='lead'?args.leadId:args.projectId;
 // Form completion/strict schema validation happens after this preflight. An
 // incomplete conversational lookup must ask for its ID, not query undefined.
 if(!['lead','project'].includes(args.view)||!Number.isSafeInteger(id)||id<1)return;
 const [[loan]]=await req.db.query('SELECT id,customer_id,lead_id,project_id FROM solar_loans WHERE '+column+'=? ORDER BY id DESC LIMIT 1',[id]);
 if(!loan)return;
 if(loan.customer_id){await require('../customerWorkspace').accessibleCustomer(req.db,loan.customer_id,req.user);return;}
 if(loan.lead_id){const lead=await require('../salesWorkflow').scopedLead(req.db,loan.lead_id,req.user);if(!lead)fail();return;}
 fail();
};

