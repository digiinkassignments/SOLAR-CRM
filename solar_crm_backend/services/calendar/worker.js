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
    send: async (payload) => {
      const ledger = require('../auditLedger');
      const details = {
        recipient: payload.to,
        subject: payload.subject,
        message_id: payload.messageId,
      };
      try {
        const result = await transport.sendMail({
          from: { name: settings.company_name || 'Solar CRM', address: user },
          ...payload,
        });
        await ledger.recordSystem(db, {
          module: 'email-delivery',
          action: 'Background email delivery attempt',
          outcome: result.rejected?.length ? 'Failed' : 'Success',
          details: { ...details, accepted: result.accepted || [], rejected: result.rejected || [] },
        });
        return result;
      } catch (e) {
        await ledger.recordSystem(db, {
          module: 'email-delivery',
          action: 'Background email delivery attempt',
          outcome: 'Failed',
          details: { ...details, error_code: e.code || 'SMTP_FAILED' },
        });
        throw e;
      }
    },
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
  const branded = require('./emailTemplate').template(
    company,
    labels[job.kind] || 'Calendar update',
    `<h2 style="font-size:20px">${escape(p.title)}</h2><p><b>Starts:</b> ${escape(when(p.start_ms))}<br/><b>Ends:</b> ${escape(when(p.end_ms))}</p><p><b>Location / link:</b> ${escape(p.location || 'Not specified')}</p><p style="white-space:pre-wrap">${escape(p.description)}</p>${link ? `<a href="${escape(link)}" style="display:inline-block;background:#C2410C;border:1px solid #9A3412;color:white;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Open meeting in CRM</a>` : '<p>Contact the organizer for changes. This email does not provide CRM access.</p>'}`
  );
  return {
    to: job.email,
    subject,
    text,
    html: branded,
    messageId: `<calendar-${job.id}@solops.cloud>`,
  };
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
module.exports = { processTenant, start, message, mailer };
