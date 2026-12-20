'use strict';
// Older previews have no run marker, so retain their conservative time-based
// retry protection. New previews bind to the exact originating request instead
// of treating unrelated actions in the same TIMESTAMP second as this run.
function associated(actions,runId){
 return actions.filter(action=>{
  let payload;try{payload=typeof action.payload_json==='string'?JSON.parse(action.payload_json):action.payload_json;}catch{}
  return !payload?.origin_run_id||payload.origin_run_id===runId;
 });
}
module.exports={associated};
