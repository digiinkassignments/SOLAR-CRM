const security = require('./sessionSecurity');
const { escape, template } = require('./calendar/emailTemplate');
const { mailer } = require('./calendar/worker');
const when = (value) =>
  value
    ? new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(value)) + ' IST'
    : 'Not recorded';
function message(job, company) {
  const p = JSON.parse(job.payload),
    loc = p.location || {};
  const safeOrigin =
    /^https:\/\/[a-z0-9-]+\.(solops\.cloud|solarcrm\.com|digiinksolutions\.com)$/.test(
      p.origin || ''
    )
      ? p.origin
      : null;
  const recorded =
    loc.status === 'recorded' && Number.isFinite(loc.latitude) && Number.isFinite(loc.longitude);
  const map = recorded
    ? `https://www.openstreetmap.org/?mlat=${loc.latitude}&mlon=${loc.longitude}#map=15/${loc.latitude}/${loc.longitude}`
    : null;
  const rows = [
    ['Signed in', when(p.signed_in_at)],
    ['Device', p.device],
    ['Browser', p.browser],
    ['IP address', p.ip],
    ['Approximate locality', p.locality || 'Not recorded'],
    [
      'Location',
      recorded
        ? `${loc.latitude.toFixed(6)}, ${loc.longitude.toFixed(6)} (estimated accuracy +/-${Math.round(loc.accuracy)} m)`
        : `Not recorded (${loc.status || 'unavailable'})`,
    ],
  ];
  const body = `<p>Hello ${escape(p.name)},</p><p>Your account was successfully signed in from a newly recognized browser. A new profile, private browsing or cleared cookies can also trigger this alert.</p><table style="width:100%;border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="padding:10px;border-bottom:1px solid #E2E8F0;font-weight:bold;vertical-align:top">${escape(k)}</td><td style="padding:10px;border-bottom:1px solid #E2E8F0;overflow-wrap:anywhere">${escape(v || 'Not recorded')}</td></tr>`).join('')}</table>${safeOrigin ? `<p><a style="display:inline-block;background:#C2410C;color:white;border:1px solid #9A3412;border-radius:8px;padding:12px 18px;text-decoration:none" href="${escape(safeOrigin)}/sessions">Review my sessions</a></p>` : ''}${map ? `<p><a href="${escape(map)}">View approximate location on map</a></p>` : ''}<p><b>Was this you?</b> If you do not recognize this sign-in, open your CRM, revoke unfamiliar sessions and change your password.</p><p style="font-size:12px;color:#64748B">Browser location is an estimate, not proof of physical presence. This records a sign-in snapshot, not live tracking.</p>${p.locality ? '<p style="font-size:12px;color:#64748B">Approximate locality data: <a href="https://www.geonames.org/">GeoNames</a>, CC BY 4.0.</p>' : ''}`;
  return {
    to: job.email,
    subject: 'Security alert: new browser sign-in',
    text: `New browser sign-in for ${p.name}\n${rows.map(([k, v]) => `${k}: ${v || 'Not recorded'}`).join('\n')}\nIf unfamiliar, review your CRM sessions, revoke access and change your password.`,
    html: template(company, 'New browser sign-in', body),
    messageId: `<security-${job.id}@solops.cloud>`,
  };
}
async function processTenant(db, options = {}) {
  await security.ensure(db);
  const now = options.now || Date.now();
  await db.query(
    "UPDATE login_security_mail SET state='failed',last_error='DELIVERY_UNCERTAIN',available_ms=? WHERE state='sending' AND locked_ms<?",
    [now + 300000, now - 300000]
  );
  const [jobs] = await db.query(
    "SELECT * FROM login_security_mail WHERE state IN ('queued','failed') AND attempts<4 AND available_ms<=? ORDER BY available_ms LIMIT 30",
    [now]
  );
  let sender;
  for (const j of jobs) {
    const [r] = await db.query(
      "UPDATE login_security_mail SET state='sending',attempts=attempts+1,locked_ms=? WHERE id=? AND state IN ('queued','failed') AND attempts<4 AND available_ms<=?",
      [now, j.id, now]
    );
    if (!r.affectedRows) continue;
    try {
      const [[user]] = await db.query(
        "SELECT id FROM users WHERE id=? AND status='Active' AND is_deleted=0",
        [j.user_id]
      );
      if (!user) {
        await db.query(
          "UPDATE login_security_mail SET state='skipped',last_error='ACCOUNT_INACTIVE' WHERE id=?",
          [j.id]
        );
        continue;
      }
      sender ||= options.sendMail
        ? { send: options.sendMail, company: 'Solar CRM' }
        : await mailer(db);
      const result = await sender.send(message(j, sender.company));
      if (!result?.accepted?.length || result.rejected?.length)
        throw Object.assign(Error(), { code: 'SMTP_REJECTED' });
      await db.query(
        "UPDATE login_security_mail SET state='sent',sent_ms=?,last_error=NULL WHERE id=?",
        [Date.now(), j.id]
      );
    } catch (e) {
      await db.query(
        "UPDATE login_security_mail SET state='failed',last_error=?,available_ms=? WHERE id=?",
        [
          String(e.code || 'MAIL_FAILED').slice(0, 100),
          now + Math.min(60, 2 ** (j.attempts + 1)) * 60000,
          j.id,
        ]
      );
    }
  }
  const cutoff = now - 90 * 86400000;
  await db.query(
    'DELETE FROM login_sessions WHERE ended_ms<? OR (ended_ms IS NULL AND expires_ms<?)',
    [cutoff, cutoff]
  );
  await db.query(
    'DELETE j FROM login_security_mail j LEFT JOIN login_sessions s ON s.id=j.session_id WHERE s.id IS NULL'
  );
  await db.query('DELETE FROM login_recognized_browsers WHERE expires_ms<?', [now]);
  await db.query('DELETE FROM login_rate_limits WHERE reset_ms<?', [now]);
}
let busy = false;
async function run() {
  if (busy) return;
  busy = true;
  try {
    const { masterDb } = require('../config/masterDb'),
      { getClientPool } = require('../config/clientDb');
    const [clients] = await masterDb.query(
      "SELECT DISTINCT db_name FROM clients WHERE status='Active'"
    );
    for (const c of clients)
      try {
        await processTenant(getClientPool(c.db_name));
      } catch (e) {
        console.error('Security email worker deferred:', e.code || e.name);
      }
  } finally {
    busy = false;
  }
}
function start() {
  setInterval(
    () => run().catch((e) => console.error('Security mail worker:', e.code || e.name)),
    15000
  ).unref();
}
module.exports = { start, processTenant, message };
