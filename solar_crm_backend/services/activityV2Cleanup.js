const v2=require('./activityV2');
function plan(rows,followups=[],surveys=[]){
 const changes=new Map(),report={rows:rows.length,normalized:0,merged:0,causal_order_recovered:0,automatic_project_duplicates_merged:0,empty_notes_hidden:0,ambiguous_pairs_skipped:0,unresolved_structure:0};
 const change=row=>{if(!changes.has(row.id))changes.set(row.id,{...row,metadata:{...v2.meta(row.metadata)}});return changes.get(row.id);};
 const call=row=>['Call','Phone Call','WhatsApp','Meeting','Site Visit'].includes(v2.type({...row,event_type:row.action_type}));
 const instant=row=>new Date(row.occurred_at||row.created_at).getTime();
 for(const source of rows){
  const row=change(source),m=row.metadata,t=v2.type({...row,event_type:row.action_type});
  row.occurred_at=row.occurred_at||row.created_at;
  row.sequence_id=row.sequence_id||row.id;
  if(row.action_type==='Lead Closed'&&['Won','Lost','On Hold'].includes(row.new_value))row.action_type=t;
  if(['Lead Assigned','Lead Reassigned','Assigned','Reassigned','Status Changed','Lead Won','Lead Lost','On Hold'].includes(row.action_type)){
   if(!v2.clean(m.reason)&&v2.clean(row.remark)&&! /^(Assigned to |Reassigned from |Status changed |Status updated |Lead marked )/i.test(row.remark))m.reason=v2.clean(row.remark);
   if(v2.clean(row.old_value)===''||['Call','Note','WhatsApp','Meeting'].includes(row.new_value)&&call(row))row.old_value=null;
  }
  if(call(row)){
   const candidates=followups.filter(f=>Number(f.lead_id)===Number(row.lead_id)&&Number(f.created_by)===Number(row.performed_by)&&v2.clean(f.note)===v2.clean(row.remark)&&Math.abs(new Date(f.created_at).getTime()-instant(row))<=5000);
   if(candidates.length===1){const f=candidates[0];for(const [key,val]of Object.entries({call_outcome:f.call_outcome,next_action:f.next_action,next_follow_up_date:f.follow_up_date,next_follow_up_time:f.next_follow_up_time})){if(!v2.clean(m[key])&&val!=null)m[key]=val;}}
  }
  if(['Note','Manual Remark'].includes(t)&&!v2.clean(row.remark)&&!v2.clean(m.note)){row.is_deleted=1;report.empty_notes_hidden++;}
  if(call(row)&&!v2.clean(row.remark)&&!v2.clean(m.note||m.call_outcome||m.outcome||m.next_action||m.next_follow_up_date||m.next_followup_at)){row.is_deleted=1;report.empty_notes_hidden++;}
  if(v2.clean(row.remark)==='')row.remark=null;
  if(!call(row)&&t!=='Note')row.remark=v2.readable(row.remark)||null;
  for(const [key,val]of Object.entries(m))if(typeof val==='string'&&!v2.clean(val))m[key]=null;
  if(['Assigned','Reassigned'].includes(t)&&!v2.clean(row.new_value)&&!m.assigned_to_name)report.unresolved_structure++;
 }
 for(const source of rows.filter(r=>r.action_type==='Follow-up Scheduled'&&!r.is_deleted&&r.performed_by)){
  const schedule=changes.get(source.id),due=v2.at(schedule.metadata.due_at||schedule.new_value);
  if(!due)continue;
  const candidates=[...changes.values()].filter(r=>!r.is_deleted&&call(r)&&Number(r.lead_id)===Number(schedule.lead_id)&&Number(r.performed_by)===Number(schedule.performed_by)&&Math.abs(instant(r)-instant(schedule))<=60000&&v2.at(r.metadata.next_followup_at||r.metadata.next_follow_up_at||r.metadata.next_follow_up_date,r.metadata.next_follow_up_time)===due);
  if(candidates.length!==1){if(candidates.length)report.ambiguous_pairs_skipped++;continue;}
  const entry=candidates[0];entry.metadata.next_followup_at=due;entry.metadata.merged_legacy_ids=[...new Set([...(entry.metadata.merged_legacy_ids||[]),schedule.id])];schedule.is_deleted=1;schedule.metadata.merged_into=entry.id;report.merged++;
 }
 for(const row of [...changes.values()].filter(r=>!r.is_deleted&&r.action_type==='Project Created')){
  const projectId=row.related_type==='project'?row.related_id:row.metadata.project_id;
  if(!projectId)continue;
  const matches=[...changes.values()].filter(r=>!r.is_deleted&&r.action_type==='Moved to Customers'&&Number(r.lead_id)===Number(row.lead_id)&&Number(r.related_type==='project'?r.related_id:r.metadata.project_id)===Number(projectId));
  if(matches.length===1&&(matches[0].metadata.automatic||row.metadata.automatic||/automatically|feasible survey/i.test(row.remark||''))){row.is_deleted=1;row.metadata.merged_into=matches[0].id;report.automatic_project_duplicates_merged++;}
 }
 for(const moved of [...changes.values()].filter(r=>!r.is_deleted&&r.action_type==='Moved to Customers'&&r.metadata.survey_id)){
  const survey=surveys.find(s=>Number(s.id)===Number(moved.metadata.survey_id)&&Number(s.lead_id)===Number(moved.lead_id));
  const completed=[...changes.values()].filter(r=>!r.is_deleted&&v2.type({...r,event_type:r.action_type})==='Site Survey Completed'&&r.related_type==='survey'&&Number(r.related_id)===Number(survey?.id)&&Number(r.lead_id)===Number(moved.lead_id));
  if(survey?.completed_at&&completed.length===1){const done=completed[0];done.occurred_at=survey.completed_at;moved.occurred_at=survey.completed_at;moved.sequence_id=Math.max(Number(moved.id),Number(done.sequence_id)+1);if(!rows.find(r=>r.id===moved.id)?.sequence_id)report.causal_order_recovered++;}
 }
 const result=[...changes.values()].filter(row=>{const original=rows.find(r=>r.id===row.id);return original.action_type!==row.action_type||original.remark!==row.remark||Number(original.is_deleted)!==Number(row.is_deleted)||!original.occurred_at||new Date(original.occurred_at).getTime()!==new Date(row.occurred_at).getTime()||Number(original.sequence_id)!==Number(row.sequence_id)||JSON.stringify(v2.meta(original.metadata))!==JSON.stringify(row.metadata);});
 report.normalized=result.length;return {changes:result,report};
}
module.exports={plan};
