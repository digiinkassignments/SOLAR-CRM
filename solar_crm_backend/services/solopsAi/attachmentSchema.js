'use strict';
// Deliberately separate from provider tools. Files never enter model context.
const definition=`solops_ai_attachments(id CHAR(36) PRIMARY KEY,target_type VARCHAR(20) NOT NULL,target_id INT NOT NULL,category VARCHAR(40) NOT NULL,stored_name VARCHAR(80) NOT NULL,original_name VARCHAR(255) NOT NULL,mime VARCHAR(80) NOT NULL,size_bytes INT NOT NULL,sha256 CHAR(64) NOT NULL,uploaded_by INT NOT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY record_file(target_type,target_id,sha256),KEY record_documents(target_type,target_id,created_at))`;
module.exports={definition,ensure:(db,options)=>require('./schema').ensure(db,[definition],options)};
