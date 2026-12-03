const cron = require('node-cron');
const mail = require('./greetingMail');
const ready = new WeakMap();
async function ensure(db) {
  if (!ready.has(db)) ready.set(db, (async () => {
    await db.query(`CREATE TABLE IF NOT EXISTS crm_customer_welcome_cursor (id INT PRIMARY KEY, last_id BIGINT NOT NULL) ENGINE=InnoDB`);
    await db.query(`CREATE TABLE IF NOT EXISTS crm_customer_welcome_mail (customer_id BIGINT PRIMARY KEY, status VARCHAR(20) NOT NULL DEFAULT 'queued', attempts INT NOT NULL DEFAULT 0, last_attempt_at DATETIME NULL, sent_at DATETIME NULL, message_id VARCHAR(255) NULL, last_error VARCHAR(80) NULL) ENGINE=InnoDB`);
    // Enable for future conversions without sending an unsolicited historical batch.
    await db.query('INSERT IGNORE INTO crm_customer_welcome_cursor (id,last_id) SELECT 1,COALESCE(MAX(id),0) FROM customers');
  })().catch(e => { ready.delete(db); throw e; }));
  return ready.get(db);
}
async function enqueue(db) {
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [[cursor]] = await c.query('SELECT last_id FROM crm_customer_welcome_cursor WHERE id=1 FOR UPDATE');
    const [[latest]] = await c.query('SELECT COALESCE(MAX(id),0) AS id FROM customers');
    await c.query(`INSERT IGNORE INTO crm_customer_welcome_mail(customer_id) SELECT id FROM customers WHERE id>? AND id<=? AND lead_id IS NOT NULL AND LOWER(status)='active'`, [cursor.last_id,latest.id]);
    await c.query('UPDATE crm_customer_welcome_cursor SET last_id=? WHERE id=1',[latest.id]);
    await c.commit();
  } catch(e) { await c.rollback(); throw e; } finally { c.release(); }
}
function template(customer, brand) {
  const e = mail.escape, name = brand.company_name || 'Solar CRM';
  const text = `Dear ${customer.customer_name}, welcome to ${name}! Your customer account ${customer.customer_code} is ready. Our team will guide you through your solar project and keep you updated on the next steps. Thank you for choosing us.`;
  const html = `<div style="background:#F4F6FA;padding:28px 12px;font-family:Arial,sans-serif;color:#172033"><div style="max-width:620px;margin:auto;background:#fff;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden"><div style="padding:28px;background:#FFF5ED;border-bottom:3px solid #C2410C"><div style="font-size:14px;font-weight:bold;color:#9A3412">${e(name)}</div><h1 style="font-size:28px;margin:16px 0 8px">Welcome to your solar journey</h1><p style="margin:0;color:#64748B">A brighter future starts here.</p></div><div style="padding:28px;line-height:1.8"><p>Dear <strong>${e(customer.customer_name)}</strong>,</p><p>Welcome to ${e(name)}! We are pleased to have you as our customer. Thank you for trusting us with your solar journey.</p><div style="padding:18px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px"><strong>Your customer details</strong><br>Customer code: ${e(customer.customer_code)}<br>System type: ${e(customer.solar_requirement || 'Not recorded')}<br>Location: ${e([customer.city,customer.state].filter(Boolean).join(', ') || 'Not recorded')}</div><h2 style="font-size:18px;margin-top:24px">What happens next?</h2><p>Your team will contact you with the next steps for your project, coordinate the required checks and keep you informed as work progresses.</p><p>Have a question? Contact our team using the details below.</p><p>Warm regards,<br><strong>${e(name)}</strong></p></div><div style="padding:20px 28px;background:#F8FAFC;border-top:1px solid #E2E8F0;font-size:13px;color:#64748B">${[brand.company_phone,brand.company_email,brand.website].filter(Boolean).map(e).join(' &bull; ')}<br>This welcome email was sent automatically after your customer account was created.</div></div></div>`;
  return {text, html};
}
async function sendWelcome(db, customer, sendMail) {
  const [brands] = await db.query('SELECT company_name,company_phone,company_email,website FROM settings ORDER BY id LIMIT 1');
  const brand = brands[0] || {};
  const content = template(customer,brand);
  const result = await (sendMail || mail.deliver)({ from: process.env.MAIL_FROM || `"${String(brand.company_name || 'Solar CRM').replace(/["\r\n]/g,'')}" <${process.env.MAIL_USER}>`, to: customer.email, subject: `Welcome to ${brand.company_name || 'Solar CRM'}!`.replace(/[\r\n]/g,' '), ...content });
  if (!result?.accepted?.length || result?.rejected?.length) throw new Error('MAIL_NOT_ACCEPTED');
  return result;
}
async function processTenant(db, sender = sendWelcome) {
  await ensure(db);
  await enqueue(db);
  if (sender === sendWelcome && !mail.configured()) return { sent: 0 };
  const [rows] = await db.query(`SELECT c.* FROM crm_customer_welcome_mail w JOIN customers c ON c.id=w.customer_id WHERE w.status IN ('queued','failed') AND w.attempts<3 AND (w.last_attempt_at IS NULL OR w.last_attempt_at<DATE_SUB(NOW(),INTERVAL 15 MINUTE)) ORDER BY c.id LIMIT 30`);
  let sent = 0;
  for (const customer of rows) {
    if (String(customer.status).toLowerCase() !== 'active' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email || '')) {
      await db.query("UPDATE crm_customer_welcome_mail SET status='skipped',last_error='NO_VALID_EMAIL_OR_INACTIVE' WHERE customer_id=? AND status IN ('queued','failed')",[customer.id]); continue;
    }
    const [claim] = await db.query("UPDATE crm_customer_welcome_mail SET status='sending',attempts=attempts+1,last_attempt_at=NOW() WHERE customer_id=? AND status IN ('queued','failed') AND attempts<3",[customer.id]);
    if (!claim.affectedRows) continue;
    let result;
    try { result = await sender(db,customer); }
    catch(e) {
      await db.query('UPDATE crm_customer_welcome_mail SET status=?,last_error=? WHERE customer_id=?', [['ETIMEDOUT','ECONNRESET','ESOCKET'].includes(e.code) ? 'uncertain' : 'failed', String(e.code || 'MAIL_FAILED').slice(0,80), customer.id]); continue;
    }
    // SMTP acceptance must not be retried if recording the result fails.
    await db.query("UPDATE crm_customer_welcome_mail SET status='sent',sent_at=NOW(),message_id=?,last_error=NULL WHERE customer_id=?",[result.messageId || null,customer.id]); sent++;
  }
  return { sent };
}
let running = false;
async function run() {
  if (running) return; running = true;
  try {
    const {masterDb} = require('../config/masterDb'), {getClientPool} = require('../config/clientDb');
    const [clients] = await masterDb.query("SELECT db_name FROM clients WHERE status='Active'");
    for (const c of clients) try { await processTenant(getClientPool(c.db_name)); } catch(e) { console.error('Customer welcome scheduler deferred:',e.code || e.name); }
  } finally { running = false; }
}
function start() { cron.schedule('* * * * *',run,{timezone:'UTC'}); run().catch(e => console.error('Welcome startup:', e.code || e.name)); }
module.exports = {ensure, enqueue, template, sendWelcome, processTenant, start};
