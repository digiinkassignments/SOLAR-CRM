require('dotenv').config({quiet:true});
const assert=require('node:assert/strict');
const {masterDb}=require('../config/masterDb');
const {getClientPool}=require('../config/clientDb');
(async()=>{
 const [[tenant]]=await masterDb.query('SELECT id,db_name FROM clients WHERE subdomain=?',['digiinksolutions']);
 const db=getClientPool(tenant.db_name);await require('../services/surveyBooking').ensure(db);
 const [cols]=await db.query("SHOW COLUMNS FROM site_surveys LIKE 'google_maps_link'");assert.equal(cols.length,1);
 const [[user]]=await db.query("SELECT id,role_id FROM users WHERE role_id=4 AND is_deleted=0 AND status='Active' LIMIT 1");assert(user);
 const token=require('jsonwebtoken').sign({...user,client_id:tenant.id},process.env.JWT_SECRET,{expiresIn:'1m'});
 const response=await fetch('https://digiinksolutions.solops.cloud/api/field-work/workspace',{headers:{authorization:'Bearer '+token}});
 const json=await response.json();assert.equal(response.status,200,json.message);
 for(const survey of json.data.surveys)assert(Object.hasOwn(survey,'google_maps_link'));
 console.log('PASS Maps link schema and live Site Engineer survey workspace API');process.exit(0);
})().catch(e=>{console.error(e.message);process.exit(1)});
