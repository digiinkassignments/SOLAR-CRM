'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {associated}=require('../services/solopsAi/runActions');
test('retry matches exact action origin even when unrelated action timestamps collide',()=>{
 const rows=[{id:'prior',state:'done',payload_json:{origin_run_id:'previous'}},{id:'own',state:'uncertain',payload_json:JSON.stringify({origin_run_id:'current'})}];
 assert.deepEqual(associated(rows,'current').map(a=>a.id),['own']);
});
test('legacy, malformed and unmarked action payloads remain conservatively protected',()=>{
 const rows=[{id:1,payload_json:'{}'},{id:2,payload_json:'broken'},{id:3}];assert.equal(associated(rows,'new').length,3);
});
