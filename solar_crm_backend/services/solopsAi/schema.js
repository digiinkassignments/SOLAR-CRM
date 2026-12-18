'use strict';
const definitions=[
   `solops_ai_settings(id TINYINT PRIMARY KEY,config_json JSON NOT NULL,version INT NOT NULL DEFAULT 1,updated_by INT NULL,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`,
   `solops_ai_conversations(id CHAR(36) PRIMARY KEY,owner_id INT NOT NULL,title VARCHAR(150) NOT NULL,context_json JSON NOT NULL,summary TEXT NOT NULL,revision INT NOT NULL DEFAULT 0,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,KEY owner_history(owner_id,updated_at))`,
   `solops_ai_messages(id BIGINT AUTO_INCREMENT PRIMARY KEY,conversation_id CHAR(36) NOT NULL,request_id CHAR(36) NOT NULL,role VARCHAR(12) NOT NULL,content_json JSON NOT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY once_message(conversation_id,request_id,role),KEY history(conversation_id,id))`,
   `solops_ai_runs(id CHAR(36) PRIMARY KEY,conversation_id CHAR(36) NOT NULL,owner_id INT NOT NULL,request_hash CHAR(64) NOT NULL,state VARCHAR(20) NOT NULL,result_json JSON NULL,error_code VARCHAR(30) NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,KEY actor_run(owner_id,conversation_id))`,
   `solops_ai_actions(id CHAR(36) PRIMARY KEY,conversation_id CHAR(36) NOT NULL,owner_id INT NOT NULL,tool_name VARCHAR(80) NOT NULL,payload_json JSON NOT NULL,payload_hash CHAR(64) NOT NULL,snapshot_hash CHAR(64) NULL,state VARCHAR(20) NOT NULL,expires_ms BIGINT NOT NULL,result_json JSON NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,KEY actor_action(owner_id,conversation_id,state))`,
   `solops_ai_usage(day CHAR(10) NOT NULL,user_id INT NOT NULL,requests INT NOT NULL DEFAULT 0,input_tokens BIGINT NOT NULL DEFAULT 0,output_tokens BIGINT NOT NULL DEFAULT 0,PRIMARY KEY(day,user_id))`,
   `solops_ai_executions(id CHAR(36) PRIMARY KEY,conversation_id CHAR(36) NOT NULL,actor_id INT NOT NULL,tool_name VARCHAR(80) NOT NULL,action_id CHAR(36) NULL,state VARCHAR(20) NOT NULL,details_json JSON NOT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,KEY actor_log(actor_id,created_at))`
  ];
const workflowDefinition=`solops_ai_workflows(id CHAR(36) PRIMARY KEY,conversation_id CHAR(36) NOT NULL,owner_id INT NOT NULL,plan_json JSON NOT NULL,state VARCHAR(20) NOT NULL,revision INT NOT NULL DEFAULT 0,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,KEY owner_chat(owner_id,conversation_id,state))`;
async function ensure(db,items,options={}){
 const cfg=db?.pool?.config?.connectionConfig;
 const isolated=cfg?.host==='127.0.0.1'&&Number(cfg.port)===3317&&/^qa_solops_[a-z0-9_]+$/i.test(cfg.database||'');
 const initialize=options.initialize===true||(process.env.NODE_ENV!=='production'&&process.env.SOLOPS_AI_SCHEMA_MODE!=='preinitialized'&&(isolated||process.env.SOLOPS_AI_SCHEMA_MODE==='development'));
 for(const definition of items){const table=definition.slice(0,definition.indexOf('('));
  if(initialize)await db.query('CREATE TABLE IF NOT EXISTS '+definition+' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
  else try{await db.query('SELECT 1 FROM `'+table+'` LIMIT 0');}catch(e){const error=Error('SolOps AI schema is not initialized. Run the reviewed staging initialization procedure.');error.status=503;error.code='AI_SCHEMA_REQUIRED';throw error;}
 }
}
module.exports={definitions,workflowDefinition,ensure};
