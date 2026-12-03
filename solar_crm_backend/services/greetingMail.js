const nodemailer=require('nodemailer');
const sharp=require('sharp');
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function configured(){return Boolean(process.env.MAIL_USER&&process.env.MAIL_PASS);}
function transport(){if(!configured())throw Object.assign(new Error('System email is not configured. Contact your administrator.'),{status:503});const port=Number(process.env.MAIL_PORT||587);return nodemailer.createTransport({host:process.env.MAIL_HOST||'smtp.gmail.com',port,secure:port===465,auth:{user:process.env.MAIL_USER,pass:process.env.MAIL_PASS},connectionTimeout:15000,socketTimeout:30000});}
async function branding(db){const [rows]=await db.query('SELECT company_name,company_phone,website FROM settings ORDER BY id LIMIT 1');return rows[0]||{company_name:'Solar CRM'};}
async function defaultCard(lead,brand,type='birthday'){
 const heading=type==='anniversary'?'Happy Anniversary!':'Happy Birthday!';
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="800"><rect width="1000" height="800" fill="#FFF9ED"/><rect x="25" y="25" width="950" height="750" rx="18" fill="none" stroke="#D4AF37" stroke-width="4"/><circle cx="500" cy="135" r="42" fill="#FDE68A"/><text x="500" y="154" text-anchor="middle" font-size="50" fill="#B45309">☀</text><g text-anchor="middle" font-family="DejaVu Sans, sans-serif"><text x="500" y="265" font-size="50" font-weight="bold" fill="#9A3412">${heading}</text><text x="500" y="335" font-size="32" fill="#334155">Dear ${escape(String(lead.customer_name||'Valued customer').slice(0,48))}</text><text x="500" y="440" font-size="23" fill="#475569">Wishing you happiness, good health</text><text x="500" y="480" font-size="23" fill="#475569">and a wonderful year ahead.</text><text x="500" y="635" font-size="20" fill="#64748B">With warm regards</text><text x="500" y="680" font-size="26" font-weight="bold" fill="#9A3412">${escape(String(brand.company_name||'Solar CRM').slice(0,52))}</text><text x="500" y="725" font-size="17" fill="#64748B">${escape(brand.company_phone||'')}</text></g></svg>`;
 return sharp(Buffer.from(svg)).png().toBuffer();
}
async function imageBuffer(data){if(!data)return null;if(typeof data!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(data)||data.length>4300000)throw Object.assign(new Error('Use a PNG poster smaller than 3MB.'),{status:400});try{return await sharp(Buffer.from(data.split(',')[1],'base64'),{limitInputPixels:16000000}).resize({width:1400,withoutEnlargement:true}).png().toBuffer();}catch{throw Object.assign(new Error('Invalid poster image.'),{status:400});}}
async function send({db,lead,type='birthday',message='',cardImage,subject,sendMail}){
 if(!lead.email)throw Object.assign(new Error('Lead does not have an email address.'),{status:400});
 const brand=await branding(db),event=type==='anniversary'?'Anniversary':'Birthday';
 const card=await imageBuffer(cardImage)||await defaultCard(lead,brand,type);
 const text=String(message||`Dear ${lead.customer_name}, wishing you a very Happy ${event}! May your year be filled with happiness, good health and prosperity.\n\nWarm regards,\n${brand.company_name||'Solar CRM'}`).slice(0,4000);
 const payload={from:process.env.MAIL_FROM||`"Solar CRM" <${process.env.MAIL_USER}>`,to:lead.email,subject:String(subject||`Happy ${event}, ${lead.customer_name}!`).replace(/[\r\n]/g,' ').slice(0,200),text,html:`<div style="max-width:650px;margin:auto;font-family:Arial,sans-serif"><img src="cid:greeting-poster" alt="Happy ${event}" style="width:100%;height:auto"/><p style="white-space:pre-wrap;line-height:1.7">${escape(text)}</p><p>${escape(brand.company_name||'Solar CRM')}</p></div>`,attachments:[{filename:`${type}-card.png`,content:card,cid:'greeting-poster',contentType:'image/png'}]};
 const result=await (sendMail||((payload)=>transport().sendMail(payload)))(payload);
 if(result?.rejected?.length||!result?.accepted?.length)throw new Error('The mail server did not accept the recipient.');
 return {messageId:result.messageId};
}
module.exports={deliver: payload => transport().sendMail(payload),send,configured,branding,defaultCard,imageBuffer,escape};
