require('dotenv').config({quiet:true});
const assert=require('node:assert/strict');
const {masterDb}=require('../config/masterDb');
const {getClientPool}=require('../config/clientDb');
(async()=>{
 const [[tenant]]=await masterDb.query('SELECT id,db_name FROM clients WHERE subdomain=?',['digiinksolutions']);
 const db=getClientPool(tenant.db_name);
 const [[user]]=await db.query("SELECT u.id,u.role_id FROM users u JOIN roles r ON r.id=u.role_id WHERE r.role_name='Application Manager' AND u.is_deleted=0 AND u.status='Active' LIMIT 1");
 assert(user,'No active Application Manager available for live verification');
 const token=require('jsonwebtoken').sign({...user,client_id:tenant.id},process.env.JWT_SECRET,{expiresIn:'1m'});
 for(const path of ['/projects','/projects/stats']){
  const response=await fetch('https://digiinksolutions.solops.cloud/api'+path,{headers:{authorization:'Bearer '+token}});
  const json=await response.json();assert.equal(response.status,200,json.message);assert.equal(json.success,true);
  console.log('PASS live Application Manager GET '+path);
 }
 process.exit(0);
})().catch(e=>{console.error(e.message);process.exit(1)});
