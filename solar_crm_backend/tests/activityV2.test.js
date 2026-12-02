const test=require('node:test'),assert=require('node:assert/strict');
const v2=require('../services/activityV2'),timeline=require('../services/leadActivityTimeline'),cleanup=require('../services/activityV2Cleanup');
const db={query:async(sql,args)=>sql.includes('FROM users')?[[{full_name:Number(args[0])===3?'Harshit':'Aditya Sethi'}]]:sql.includes('FROM projects')?[[{id:8,customer_id:9,project_number:'PROJ-2026-00001'}]]:sql.includes('FROM site_surveys')?[[{engineer_name:'Ishaan Engineer',site_notes:'Call before arriving',feasibility_verdict:'Feasible',proposed_capacity_kw:5}]]:[[]]};
const entry={id:1,lead_id:7,actor_name:'Aditya Sethi',created_at:'2026-12-02T05:30:00Z'};
test('assignment and reassignment show owners and reason once, with blank reasons hidden',async()=>{
 const e=await v2.present(db,{...entry,event_type:'Lead Reassigned',old_value:'2',new_value:'3',text:'xc',metadata:{reason:'xc'}});
 assert.equal(e.text,'Reassigned from Aditya Sethi to Harshit by Aditya Sethi.');assert.deepEqual(e.details,[{label:'Reason',value:'xc'}]);
 const blank=await v2.present(db,{...entry,event_type:'Lead Assigned',new_value:'3',text:'NIL'});assert.equal(blank.text,'Assigned to Harshit by Aditya Sethi.');assert.equal(blank.details.length,0);
});
test('survey schedule has one readable date and no repeated date/time details',async()=>{
 const e=await v2.present(db,{...entry,event_type:'Site Survey Scheduled',related_id:4,metadata:{engineer_name:'Ishaan Engineer',date:'2026-12-04',time:'10:00'}});
 assert.equal(e.text,'Site survey scheduled with Ishaan Engineer for 04 Dec 2026, 10:00 AM IST.');assert.deepEqual(e.details,[{label:'Instructions',value:'Call before arriving'}]);
 const moved=await v2.present(db,{...entry,event_type:'Survey Rescheduled',metadata:{old_date:'2026-12-04',old_time:'10:00',date:'2026-12-05',time:'15:30'}});assert.match(moved.text,/04 Dec 2026, 10:00 AM IST to 05 Dec 2026, 03:30 PM IST/);
});
test('call contains outcome, note, next action and follow-up while unchanged status is omitted',async()=>{
 const e=await v2.present(db,{...entry,event_type:'Call',text:'Called twice',metadata:{call_outcome:'No answer',next_action:'Call again',next_follow_up_date:'2026-12-04',next_follow_up_time:'11:00',status_from:'New Lead',status_to:'New Lead'}});
 assert.equal(e.text,'Call logged.');assert.deepEqual(e.details.map(f=>f.label),['Outcome','Note','Next action','Next follow-up']);assert.equal(e.details[3].value,'04 Dec 2026, 11:00 AM IST');
});
test('won, customer conversion and legacy timestamps use correct English templates',async()=>{
 const won=await v2.present(db,{...entry,event_type:'Lead Closed',new_value:'Won',text:'a',metadata:{reason:'a'}});assert.equal(won.event_type,'Lead Won');assert.equal(won.details.length,1);
 const moved=await v2.present(db,{...entry,event_type:'Moved to Customers',related_type:'project',related_id:8,text:'Customer mein shift ho gaya'});assert.equal(moved.text,'Moved to Customers. Project PROJ-2026-00001 was created automatically.');
 assert.equal(v2.date('2026-1201T11:00:00+05:30'),'01 Dec 2026, 11:00 AM IST');
});
test('timeline SQL orders by occurrence and sequence only and maps assignments into Status filter',async()=>{
 let selection;const fake={query:async sql=>{if(sql.startsWith('SELECT COUNT'))return [[{total:0}]];if(sql.startsWith('SELECT l.id')){selection=sql;return [[]];}return [[]];}};
 await timeline.timeline(fake,7,{filter:'status'});assert.match(selection,/ORDER BY COALESCE\(l.occurred_at,l.created_at\) DESC, COALESCE\(l.sequence_id,l.id\) DESC/);assert.doesNotMatch(selection,/ORDER BY[^]*CASE WHEN/);assert.match(selection,/'Lead Reassigned'/);
 await assert.rejects(timeline.editRemark(fake,7,1,1,'change'),{status:403});
});
test('required event structure is enforced without requiring a reason',()=>{
 assert.throws(()=>v2.validate({eventType:'Lead Assigned'}),{status:400});assert.throws(()=>v2.validate({eventType:'Status Changed',newValue:'Contacted'}),{status:400});
 assert.doesNotThrow(()=>v2.validate({eventType:'Lead Assigned',newValue:'3',metadata:{reason:''}}));assert.doesNotThrow(()=>v2.validate({eventType:'Status Changed',oldValue:'New Lead',newValue:'Contacted'}));
});
test('cleanup merges only an unambiguous matching follow-up and retains user notes',()=>{
 const rows=[{id:1,lead_id:7,performed_by:1,action_type:'Follow-up Added',remark:'a',new_value:'Call',metadata:{followup_type:'Call',next_follow_up_date:'2026-12-04',next_follow_up_time:'11:00'},created_at:'2026-12-02T05:30:00Z',is_deleted:0},{id:2,lead_id:7,performed_by:1,action_type:'Follow-up Scheduled',new_value:'2026-12-04T11:00:00+05:30',created_at:'2026-12-02T05:30:01Z',is_deleted:0},{id:3,lead_id:7,performed_by:1,action_type:'Manual Remark',remark:'NIL',created_at:'2026-12-02T05:31:00Z',is_deleted:0}];
 const {changes,report}=cleanup.plan(rows);assert.equal(report.merged,1);assert.equal(changes.find(e=>e.id===1).remark,'a');assert.equal(changes.find(e=>e.id===2).is_deleted,1);assert.equal(report.empty_notes_hidden,1);
 const again=cleanup.plan(changes);assert.equal(again.report.merged,0);
});
test('logging a complete outcome writes one activity without a scheduled/completed companion',async()=>{
 const model=require('../models/leadModel');const queries=[];const fake={query:async(sql,params=[])=>{assert.equal((sql.match(/\?/g)||[]).length,params.length);queries.push(sql);return [{insertId:5}];}};
 await model.addFollowup(7,{note:'',followup_type:'Call',call_outcome:'No answer',next_action:'Call again',next_follow_up_date:'2026-12-04',next_follow_up_time:'11:00'},1,fake);
 assert.equal(queries.filter(s=>s.startsWith('INSERT INTO lead_activity_logs')).length,1);assert.equal(queries.some(s=>s.includes('crm_lead_event_outbox')),false);
});
test('historical automatic customer conversion follows its completed survey using the recorded cause time',()=>{
 const rows=[{id:5,lead_id:7,action_type:'Moved to Customers',related_type:'project',related_id:8,metadata:{survey_id:4,automatic:true},created_at:'2026-12-02T05:30:00Z',is_deleted:0},{id:6,lead_id:7,action_type:'Survey Completed',related_type:'survey',related_id:4,created_at:'2026-12-02T05:30:00Z',is_deleted:0}];
 const {changes,report}=cleanup.plan(rows,[],[{id:4,lead_id:7,completed_at:'2026-12-02T05:29:59Z'}]);assert.equal(report.causal_order_recovered,1);const moved=changes.find(r=>r.id===5),done=changes.find(r=>r.id===6);assert.equal(moved.occurred_at,done.occurred_at);assert(moved.sequence_id>done.sequence_id);
});
test('document access retains private bank-document restrictions and rejects path traversal',async()=>{
 const serve=require('../services/leadActivityDocument');let status;const res={sendStatus:n=>{status=n;return res},set(){},download(){throw Error('Must not read a file');}};
 await serve({query(){throw Error('No bank data may be fetched');}},{lead_id:7,metadata:{source_table:'customer_documents',document_id:1}},{role_id:3,id:3},res);assert.equal(status,403);
 await serve({query:async(sql,args)=>{assert.deepEqual(args,[1,7]);return [[{stored_name:'../secret',assigned_engineer_id:4}]];}},{lead_id:7,metadata:{source_table:'survey_documents',document_id:1}},{role_id:4,id:4},res);assert.equal(status,404);
});
