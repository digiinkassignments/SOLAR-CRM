let running=false;
async function run(){if(running)return;running=true;try{const {masterDb}=require('../config/masterDb'),{getClientPool}=require('../config/clientDb');const [clients]=await masterDb.query("SELECT db_name FROM clients WHERE status='Active'");for(const client of clients){if(!/^db_client_\d+$/.test(client.db_name))continue;try{await require('./announcements').processTenant(getClientPool(client.db_name));}catch(e){console.error('Announcement queue deferred:',e.code||'WORKER_FAILED');}}}finally{running=false;}}
function start(){const timer=setInterval(()=>run().catch(()=>{}),15000);timer.unref();}
module.exports={run,start};
