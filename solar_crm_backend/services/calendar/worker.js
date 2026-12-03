const nodemailer = require('nodemailer');
const core = require('./core');
const escape = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const when = (ms) =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(Number(ms))) + ' IST';
async function mailer(db) {
  let settings = {};
  try {
    const [rows] = await db.query('SELECT * FROM settings ORDER BY id LIMIT 1');
    settings = rows[0] || {};
  } catch (e) {
    if (e.code !== 'ER_NO_SUCH_TABLE') throw e;
  }
  const user = settings.smtp_username || process.env.MAIL_USER,
    pass = settings.smtp_password || process.env.MAIL_PASS,
    host = settings.smtp_host || process.env.MAIL_HOST,
    port = Number(settings.smtp_port || process.env.MAIL_PORT || 587);
  if (!host || !user || !pass)
    throw Object.assign(Error('SMTP is not configured'), { code: 'SMTP_NOT_CONFIGURED' });
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: settings.smtp_encryption === 'TLS',
    auth: { user, pass },
    connectionTimeout: 10000,
    socketTimeout: 20000,
  });
  return {
    send: (payload) =>
      transport.sendMail({
        from: { name: settings.company_name || 'Solar CRM', address: user },
        ...payload,
      }),
    company: settings.company_name || 'Solar CRM',
  };
}
function message(job, company = 'Solar CRM') {
  const p = JSON.parse(job.payload),
    labels = {
      invitation: 'Meeting scheduled',
      updated: 'Meeting updated',
      removed: 'Meeting invitation removed',
      cancelled: 'Meeting cancelled',
      reminder: 'Meeting reminder',
    };
  const subject = `${labels[job.kind] || 'Meeting'}: ${p.title}`
    .replace(/[\r\n]/g, ' ')
    .slice(0, 220);
  const link = job.user_id && job.kind !== 'removed' ? `${p.origin}/calendar?event=${p.id}` : null;
  const text = `${subject}\n${when(p.start_ms)} – ${when(p.end_ms)}\nLocation / link: ${p.location || 'Not specified'}\n${p.description || ''}\n${link ? 'Open meeting in CRM: ' + link : 'Please contact the organizer for changes. This email does not create CRM access.'}`;
  const html = `<div style="background:#F8FAFC;padding:24px;font-family:Arial,sans-serif"><div style="max-width:620px;margin:auto;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;background:white"><div style="background:#9A3412;color:white;padding:22px"><div style="font-size:12px">${escape(company)}</div><h2 style="margin:8px 0">${escape(labels[job.kind])}</h2></div><div style="padding:24px"><h3>${escape(p.title)}</h3><p><b>Starts:</b> ${escape(when(p.start_ms))}<br/><b>Ends:</b> ${escape(when(p.end_ms))}</p><p><b>Location / link:</b> ${escape(p.location || 'Not specified')}</p><p style="white-space:pre-wrap;line-height:1.6">${escape(p.description)}</p>${link ? `<a href="${escape(link)}" style="display:inline-block;background:#C2410C;color:white;padding:12px 18px;border-radius:8px;text-decoration:none">Open meeting in CRM</a>` : '<p>Contact the organizer for changes. This invitation does not provide CRM access.</p>'}<p style="font-size:12px;color:#64748B">All times are IST. This message is not an RSVP confirmation.</p></div></div></div>`;
  return { to: job.email, subject, text, html, messageId: `<calendar-${job.id}@solops.cloud>` };
}
async function processTenant(db, options = {}) {
  await core.ensure(db);
  const now = options.now || Date.now();
  // A crashed SMTP send is uncertain, not safe to silently duplicate.
  await db.query(
    "UPDATE crm_calendar_jobs SET state='failed',last_error='DELIVERY_UNCERTAIN',available_ms=? WHERE state='sending' AND locked_ms<?",
    [now + 300000, now - 300000]
  );
  const [jobs] = await db.query(
    "SELECT j.* FROM crm_calendar_jobs j JOIN crm_calendar_events e ON e.id=j.event_id AND e.version=j.event_version WHERE j.state IN ('queued','failed') AND j.attempts<3 AND j.available_ms<=? AND (j.kind<>'reminder' OR (e.status='scheduled' AND e.start_ms>?)) ORDER BY j.channel,j.available_ms LIMIT 60",
    [now, now]
  );
  let sender;
  for (const job of jobs) {
    const c = await db.getConnection();
    let claimed = false;
    try {
      await c.beginTransaction();
      const [[current]] = await c.query(
        'SELECT version,status FROM crm_calendar_events WHERE id=? FOR UPDATE',
        [job.event_id]
      );
      if (!current || Number(current.version) !== Number(job.event_version)) {
        await c.rollback();
        continue;
      }
      if (job.user_id) {
        const [[recipient]] = await c.query(
          "SELECT id FROM users WHERE id=? AND status='Active' AND is_deleted=0",
          [job.user_id]
        );
        if (!recipient) {
          await c.query(
            "UPDATE crm_calendar_jobs SET state='superseded',last_error='RECIPIENT_UNAVAILABLE' WHERE id=? AND state IN ('queued','failed')",
            [job.id]
          );
          await c.commit();
          continue;
        }
      }
      const [claim] = await c.query(
        "UPDATE crm_calendar_jobs SET state='sending',attempts=attempts+1,locked_ms=? WHERE id=? AND state IN ('queued','failed') AND attempts<3 AND available_ms<=?",
        [now, job.id, now]
      );
      if (!claim.affectedRows) {
        await c.rollback();
        continue;
      }
      claimed = true;
      if (job.channel === 'bell') {
        const p = JSON.parse(job.payload);
        await c.query(
          'INSERT INTO notifications(user_id,title,body,type,reference_id) VALUES (?,?,?,?,NULL)',
          [
            job.user_id,
            `${job.kind === 'reminder' ? 'Meeting reminder' : 'Meeting ' + job.kind}: ${p.title}`,
            `${when(p.start_ms)} — ${p.location || 'See your calendar'} · Open Calendar to view details.`,
            'calendar_' + job.kind,
          ]
        );
        await c.query(
          "UPDATE crm_calendar_jobs SET state='sent',sent_ms=?,last_error=NULL WHERE id=?",
          [Date.now(), job.id]
        );
      }
      await c.commit();
    } catch (e) {
      await c.rollback();
      if (claimed)
        await db.query(
          "UPDATE crm_calendar_jobs SET state='failed',last_error=?,available_ms=? WHERE id=?",
          [String(e.code || 'NOTIFICATION_FAILED').slice(0, 100), now + 60000, job.id]
        );
      continue;
    } finally {
      c.release();
    }
    if (job.channel !== 'email') continue;
    try {
      sender =
        sender ||
        (options.sendMail ? { send: options.sendMail, company: 'Solar CRM' } : await mailer(db));
      const result = await sender.send(message(job, sender.company));
      if (!result?.accepted?.length || result.rejected?.length)
        throw Object.assign(Error('SMTP did not accept recipient'), { code: 'SMTP_REJECTED' });
      await db.query(
        "UPDATE crm_calendar_jobs SET state='sent',sent_ms=?,last_error=NULL WHERE id=?",
        [Date.now(), job.id]
      );
    } catch (e) {
      await db.query(
        "UPDATE crm_calendar_jobs SET state='failed',last_error=?,available_ms=? WHERE id=?",
        [
          String(e.code || 'MAIL_FAILED').slice(0, 100),
          now + Math.min(30, 2 ** (job.attempts + 1)) * 60000,
          job.id,
        ]
      );
    }
  }
  return jobs.length;
}
let running = false;
async function run() {
  if (running) return;
  running = true;
  try {
    const { masterDb } = require('../../config/masterDb'),
      { getClientPool } = require('../../config/clientDb');
    const [clients] = await masterDb.query("SELECT db_name FROM clients WHERE status='Active'");
    for (const c of clients)
      try {
        await processTenant(getClientPool(c.db_name));
      } catch (e) {
        console.error('Calendar job deferred:', e.code || e.name);
      }
  } finally {
    running = false;
  }
}
function start() {
  require('node-cron').schedule(
    '* * * * *',
    () => run().catch((e) => console.error('Calendar worker deferred:', e.code || e.name)),
    { timezone: 'UTC' }
  );
}
module.exports = { processTenant, start, message };
