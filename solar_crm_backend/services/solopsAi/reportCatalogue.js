'use strict';
// Preserve the authorised field directory without forwarding its much larger
// UI labels/SQL metadata. Never include record values or expressions.
function compact(body){
 const datasets=Array.isArray(body.data)?body.data:[];
 const data=datasets.slice(0,50).map(dataset=>({
  id:dataset.id,label:String(dataset.label||'').slice(0,100),available:!!dataset.available,
  fields:(dataset.fields||[]).filter(field=>/^[a-zA-Z0-9_]+$/.test(field.id)&&['number','date','text'].includes(field.type)).map(field=>field.id+':'+({number:'n',date:'d',text:'t'}[field.type])).join(',')
 }));
 const result={data,field_types:{n:'number',d:'date',t:'text'},usage:'Use exact dataset and field IDs from this directory. report_query requires mode=summary for aggregates or mode=records for rows. fields is a comma-separated id:type directory, never record data.'};
 if(JSON.stringify(result).length>22000)require('./policy').fail('The report field directory exceeds the safe size. Use the original report workspace to choose a bounded report.',413);
 return result;
}
module.exports={compact};
