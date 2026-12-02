const crypto = require('crypto');
function tenant(req) { return String(req.clientInfo?.id || req.user?.client_id || ''); }
function secret() { if (!process.env.JWT_SECRET) throw new Error('JWT secret is required.'); return process.env.JWT_SECRET; }
function encode(id, req) { const data = Buffer.from(JSON.stringify({lead:Number(id),tenant:tenant(req)})).toString('base64url'); return data+'.'+crypto.createHmac('sha256',secret()).update('lead-view:'+data).digest('base64url'); }
function decode(reference, req) { const [data,signature,...extra]=String(reference||'').split('.');if(extra.length||!data||!signature||data.length>200) return null;const expected=crypto.createHmac('sha256',secret()).update('lead-view:'+data).digest();let actual;try{actual=Buffer.from(signature,'base64url');}catch{return null;}if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected))return null;try{const payload=JSON.parse(Buffer.from(data,'base64url').toString());return payload.tenant===tenant(req)&&Number.isSafeInteger(payload.lead)&&payload.lead>0?payload.lead:null;}catch{return null;} }
function decorate(rows,req){for(const row of rows)row.reference=encode(row.id,req);}
module.exports={encode,decode,decorate};
