const test=require('node:test'),assert=require('node:assert/strict');
const state=require('../services/leadStateSummary'),timeline=require('../services/leadActivityTimeline'),model=require('../models/leadModel');
test('Edit Lead saves changed statuses once with optional reason and retains structural guards',async()=>{
 const original={load:state.load,validate:state.validateChange,ensure:timeline.ensure,record:timeline.record};
 let summary={status:'New Lead'},checked=[],events=[],queries=[];
 state.load=async()=>new Map([[7,summary]]);state.validateChange=async(_db,_lead,target,reason)=>checked.push({target,reason});timeline.ensure=async()=>{};timeline.record=async(_db,event)=>events.push(event);
 const lead={id:7,status:'New Lead',assigned_to:3,assigned_by:1,customer_name:'Test',mobile_number:'9876543210',solar_requirement:'Residential',interest_status:'Interested',required_kw:5,remark:'Existing initial note',lead_source:'Website',priority:'High'};
 const db={query:async(sql,params)=>{queries.push({sql,params});if(sql.startsWith('SHOW COLUMNS'))return [[{Field:'dob'}]];if(sql.startsWith('SELECT * FROM leads'))return [[lead]];return [{affectedRows:1}];}};
 try{
  await model.updateLead(7,{...lead,status:'Qualified'},1,db);
  assert.deepEqual(checked,[{target:'Qualified',reason:''}]);assert.equal(events.length,1);assert.equal(events[0].oldValue,'New Lead');assert.equal(events[0].newValue,'Qualified');assert.equal(events[0].metadata.reason,null);assert.equal(events[0].text,'');
  events=[];await model.updateLead(7,{...lead,status:'New Lead'},1,db);assert.equal(events.length,0);
  lead.status='Qualified';summary={status:'Qualified'};await model.updateLead(7,{...lead,status:'Contacted',reason:'a'},1,db);assert.equal(events[0].metadata.reason,'a');
  queries=[];await assert.rejects(model.updateLead(7,{...lead,status:'Quotation Sent'},1,db),/Send a quotation/);assert(!queries.some(q=>q.sql.includes('UPDATE leads SET')));
  summary={status:'Won'};await assert.rejects(model.updateLead(7,{...lead,status:'Contacted'},1,db),/won lead/);
  summary={status:'Qualified',next_survey:{status:'scheduled'}};await assert.rejects(model.updateLead(7,{...lead,status:'Lost'},1,db),/Cancel the scheduled survey/);
  summary={status:'Qualified'};await assert.rejects(model.updateLead(7,{...lead,status:'On Hold'},1,db),/future revisit/);
 }finally{state.load=original.load;state.validateChange=original.validate;timeline.ensure=original.ensure;timeline.record=original.record;}
});
