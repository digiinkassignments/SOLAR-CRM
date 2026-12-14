const { createHash, randomUUID } = require('node:crypto');
const core = require('./calendar/core');
const { mailer } = require('./calendar/worker');
const { escape, template } = require('./calendar/emailTemplate');
async function ensure(db) {
  await db.query(
    `CREATE TABLE IF NOT EXISTS crm_followup_mail_jobs(id CHAR(36) PRIMARY KEY,dedupe_key CHAR(64) UNIQUE,lead_id INT NOT NULL,user_id INT NOT NULL,email VARCHAR(180) NOT NULL,payload LONGTEXT NOT NULL,state VARCHAR(20) NOT NULL DEFAULT 'queued',attempts INT NOT NULL DEFAULT 0,available_ms BIGINT NOT NULL,locked_ms BIGINT NULL,last_error VARCHAR(100) NULL,sent_ms BIGINT NULL,INDEX followup_mail_due(state,available_ms)) ENGINE=InnoDB`
  );
}
async function enqueue(db, leadId, prepared = false) {
  if (!prepared) await ensure(db);
  const [[lead]] = await db.query(
    `SELECT l.id,l.lead_code,l.customer_name,l.assigned_to,l.next_action,DATE_FORMAT(l.next_follow_up_date,'%Y-%m-%d') AS day,TIME_FORMAT(l.next_follow_up_time,'%H:%i:%s') AS time FROM leads l WHERE l.id=? AND l.is_deleted=0 AND l.status NOT IN ('Won','Lost','Invalid','Not Interested')`,
    [leadId]
  );
  if (!lead?.day) return;
  const [users] = await db.query(
    "SELECT id,email,full_name FROM users WHERE status='Active' AND is_deleted=0 AND (role_id=1 OR id=?) ORDER BY id",
    [lead.assigned_to]
  );
  const seen = new Set();
  for (const u of users) {
    const email = String(u.email || '')
      .trim()
      .toLowerCase();
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || seen.has(email)) continue;
    seen.add(email);
    for (const kind of [
      'scheduled',
      ...(lead.time && core.instant(lead.day, lead.time) > Date.now() ? ['reminder'] : []),
    ]) {
      const key = createHash('sha256')
        .update(
          JSON.stringify([
            lead.id,
            lead.day,
            lead.time,
            lead.next_action,
            lead.assigned_to,
            email,
            kind,
          ])
        )
        .digest('hex');
      await db.query(
        `INSERT IGNORE INTO crm_followup_mail_jobs(id,dedupe_key,lead_id,user_id,email,payload,available_ms) VALUES (?,?,?,?,?,?,?)`,
        [
          randomUUID(),
          key,
          lead.id,
          u.id,
          email,
          JSON.stringify({ ...lead, recipient: u.full_name, kind }),
          kind === 'reminder' ? core.instant(lead.day, lead.time) : Date.now(),
        ]
      );
    }
  }
}
function message(job, company) {
  const p = JSON.parse(job.payload);
  const when =
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'full',
      ...(p.time ? { timeStyle: 'short' } : {}),
    }).format(new Date(core.instant(p.day, p.time))) + (p.time ? ' IST' : ' - Time not recorded');
  const label = p.kind === 'reminder' ? 'Follow-up reminder' : 'Follow-up scheduled';
  const subject = `${label}: ${p.customer_name}`.replace(/[\r\n]/g, ' ').slice(0, 220);
  const body = `<p>Hello ${escape(p.recipient)},</p><p>${p.kind === 'reminder' ? 'Your scheduled lead follow-up is due now.' : 'A lead follow-up has been scheduled.'} Please review the details in your CRM.</p><table style="width:100%;border-collapse:collapse"><tr><td style="padding:12px;border-bottom:1px solid #E2E8F0"><b>Lead</b></td><td>${escape(p.customer_name)} (${escape(p.lead_code)})</td></tr><tr><td style="padding:12px;border-bottom:1px solid #E2E8F0"><b>When</b></td><td>${escape(when)}</td></tr><tr><td style="padding:12px"><b>Next action</b></td><td>${escape(p.next_action || 'Follow up with the lead')}</td></tr></table>`;
  return {
    to: job.email,
    subject,
    text: `${subject}\n${when}\n${p.next_action || 'Follow up with the lead'}\nOpen your CRM calendar to review this follow-up.`,
    html: template(company, label, body),
    messageId: `<followup-${job.id}@solops.cloud>`,
  };
}
async function processTenant(db, options = {}) {
  await ensure(db);
  const now = options.now || Date.now();
  await db.query(
    "UPDATE crm_followup_mail_jobs SET state='uncertain',last_error='DELIVERY_UNCERTAIN',available_ms=? WHERE state='sending' AND locked_ms<?",
    [now + 300000, now - 300000]
  );
  const [jobs] = await db.query(
    "SELECT * FROM crm_followup_mail_jobs WHERE state IN ('queued','failed') AND attempts<3 AND available_ms<=? ORDER BY available_ms LIMIT 50",
    [now]
  );
  if(jobs.length&&!options.sendMail&&!await require('./tenantMail').configured(db))return;
  let sender;
  for (const j of jobs) {
    const [claim] = await db.query(
      "UPDATE crm_followup_mail_jobs SET state='sending',attempts=attempts+1,locked_ms=? WHERE id=? AND state IN ('queued','failed') AND attempts<3 AND available_ms<=?",
      [now, j.id, now]
    );
    if (!claim.affectedRows) continue;
    try {
      const [[u]] = await db.query(
        "SELECT id,role_id FROM users WHERE id=? AND status='Active' AND is_deleted=0",
        [j.user_id]
      );
      const [[l]] = await db.query(
        "SELECT DATE_FORMAT(next_follow_up_date,'%Y-%m-%d') AS day,TIME_FORMAT(next_follow_up_time,'%H:%i:%s') AS time,next_action,assigned_to FROM leads WHERE id=? AND is_deleted=0 AND status NOT IN ('Won','Lost','Invalid','Not Interested')",
        [j.lead_id]
      );
      const p = JSON.parse(j.payload);
      if (
        !u ||
        !l ||
        (Number(u.role_id) !== 1 && Number(j.user_id) !== Number(l?.assigned_to)) ||
        l.day !== p.day ||
        l.time !== p.time ||
        l.next_action !== p.next_action ||
        Number(l.assigned_to) !== Number(p.assigned_to)
      ) {
        await db.query("UPDATE crm_followup_mail_jobs SET state='superseded' WHERE id=?", [j.id]);
        continue;
      }
      sender =
        sender ||
        (options.sendMail ? { send: options.sendMail, company: 'Solar CRM' } : await mailer(db));
      const r = await sender.send(message(j, sender.company));
      if (!r?.accepted?.length || r.rejected?.length)
        throw Object.assign(Error(), { code: 'SMTP_REJECTED' });
      await db.query(
        "UPDATE crm_followup_mail_jobs SET state='sent',sent_ms=?,last_error=NULL WHERE id=?",
        [Date.now(), j.id]
      );
    } catch (e) {
      await db.query(
        "UPDATE crm_followup_mail_jobs SET state=?,last_error=?,available_ms=? WHERE id=?",
        [e.code==='SMTP_DELIVERY_UNCERTAIN'?'uncertain':'failed',String(e.code || 'MAIL_FAILED').slice(0, 100), now + 2 ** (j.attempts + 1) * 60000, j.id]
      );
    }
  }
}
async function safeEnqueue(db, id) {
  try {
    await enqueue(db, id);
  } catch (e) {
    console.error('Follow-up email queue deferred:', e.code || e.name);
  }
}
module.exports = { ensure, enqueue, safeEnqueue, processTenant, message };
