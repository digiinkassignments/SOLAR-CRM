'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {compact}=require('../services/solopsAi/reportCatalogue'),{chart}=require('../services/solopsAi/agent');
test('compact directory preserves authorised IDs/types below disclosure bound without values or SQL',()=>{
 const original={data:Array.from({length:39},(_,i)=>({id:'dataset_'+i,label:'QA dataset',available:true,fields:Array.from({length:30},(_,j)=>({id:'field_'+j,type:'number',expr:'SECRET SQL',sample:'PRIVATE RECORD'}))}))};
 const result=compact(original);assert(JSON.stringify(result).length<22000);assert.equal(result.data.length,39);assert(result.data[0].fields.includes('field_29:n'));assert(!JSON.stringify(result).includes('SECRET SQL'));assert(!JSON.stringify(result).includes('PRIVATE RECORD'));
});
test('oversize directory fails explicitly rather than silently removing all field guidance',()=>{
 assert.throws(()=>compact({data:Array.from({length:50},(_,i)=>({id:'qa_'+i,fields:Array.from({length:150},(_,j)=>({id:'long_qa_field_'+j,type:'text'}))}))}),e=>e.status===413);
});
test('chart accepts both exact result-root and legacy data-relative paths',()=>{
 const result={kind:'data',tool:'report_query',data:{data:{rows:[{g0:'2026-07',m0:'1200'}]}}},args={result_index:0,label:'g0',value:'m0',type:'bar',title:'QA'};
 assert.deepEqual(chart({...args,array_path:'data.rows'},[result]).data,[{label:'2026-07',value:1200}]);
 assert.deepEqual(chart({...args,array_path:'data.data.rows'},[result]).data,[{label:'2026-07',value:1200}]);
 assert.throws(()=>chart({...args,array_path:'other.rows'},[result]));
});
test('two different verified arrays at an ambiguous chart path are rejected',()=>{
 const result={kind:'data',tool:'qa',rows:[{x:'a',n:1}],data:{rows:[{x:'b',n:2}]}};
 assert.throws(()=>chart({result_index:0,array_path:'rows',label:'x',value:'n',type:'bar',title:'QA'},[result]),/ambiguous/);
});
