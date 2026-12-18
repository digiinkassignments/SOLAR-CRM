'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),provider=require('../services/solopsAi/provider');
test('outbound production transport fails closed without a reviewed policy before credentials/network',async()=>{
 const saved={approved:process.env.SOLOPS_AI_DATA_POLICY_APPROVED,reference:process.env.SOLOPS_AI_DATA_POLICY_REVIEW_REFERENCE};
 try{delete process.env.SOLOPS_AI_DATA_POLICY_APPROVED;delete process.env.SOLOPS_AI_DATA_POLICY_REVIEW_REFERENCE;
 await assert.rejects(provider.turn('x',[],[]),e=>e.status===503&&/policy/.test(e.message));await assert.rejects(provider.stream('x',[],[]),e=>e.status===503&&/policy/.test(e.message));
 process.env.SOLOPS_AI_DATA_POLICY_APPROVED='reviewed-v1';assert.equal(provider.disclosureStatus().approved,false);process.env.SOLOPS_AI_DATA_POLICY_REVIEW_REFERENCE='SEC-2026-LOCAL-EXAMPLE';assert.equal(provider.disclosureStatus().approved,true);
 }finally{for(const [key,value]of [['SOLOPS_AI_DATA_POLICY_APPROVED',saved.approved],['SOLOPS_AI_DATA_POLICY_REVIEW_REFERENCE',saved.reference]])if(value===undefined)delete process.env[key];else process.env[key]=value;}
});
test('synthetic scope rejects production pools and mismatched database without environment bypass',async()=>{
 const actor={id:1,full_name:'QA Synthetic',email:'qa@example.invalid'};
 for(const options of [{host:'127.0.0.1',port:3306,database:'qa_solops_local'},{host:'remote',port:3317,database:'qa_solops_local'},{host:'127.0.0.1',port:3317,database:'client_production'}])await assert.rejects(provider.withSyntheticQa({pool:{config:{connectionConfig:options}}},actor,()=>{}),e=>e.status===403);
 await assert.rejects(provider.withSyntheticQa({pool:{config:{connectionConfig:{host:'127.0.0.1',port:3317,database:'qa_solops_local'}}},query:async()=>[[{schema_name:'production'}]]},actor,()=>{}),e=>e.status===403);
});
test('field minimization removes contact/free text/document facts while preserving business amounts IDs and user arguments',()=>{
 const source={contents:[{role:'user',parts:[{text:JSON.stringify({recent_user_messages:['Call QA'],request:'Use the address I supplied',authorised_page:{id:1,customer_name:'QA Person',customer_email:'qa@example.invalid',notes:'private note',amount:500},company_knowledge:[{description:'restricted'}]})}]},{role:'function',parts:[{functionResponse:{name:'lead_get',response:{result:{id:1,phone:'9876543210',address:'Private address',attachments:['private.pdf'],status:'New Lead',amount:500,nested:{account_number:'123456789'}}}}}]},{role:'model',parts:[{functionCall:{name:'lead_create',args:{customer_name:'QA Person',mobile_number:'9876543210'}}}]}]};
 const actual=provider.outboundBody(source);assert(!JSON.stringify(actual.contents[1]).includes('9876543210'));assert(!JSON.stringify(actual).includes('private note'));assert(!JSON.stringify(actual).includes('private.pdf'));assert.equal(actual.contents[1].parts[0].functionResponse.response.result.amount,500);assert.equal(actual.contents[2].parts[0].functionCall.args.mobile_number,'9876543210');assert.equal(source.contents[1].parts[0].functionResponse.response.result.phone,'9876543210');
});
