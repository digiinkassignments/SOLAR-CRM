const escape = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
function template(company, title, body) {
  return `<div style="background:#F1F5F9;padding:28px 12px;font-family:Arial,Helvetica,sans-serif;color:#0F172A"><div style="max-width:640px;margin:auto;background:#FFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden"><div style="padding:26px;background:#9A3412;color:#FFF;border-bottom:5px solid #FB923C"><div style="font-size:14px;font-weight:bold;letter-spacing:1px">${escape(company)}</div><h1 style="font-size:24px;line-height:1.3;margin:12px 0 0">${escape(title)}</h1></div><div style="padding:26px;font-size:15px;line-height:1.7">${body}</div><div style="padding:18px 26px;background:#F8FAFC;border-top:1px solid #E2E8F0;color:#64748B;font-size:12px">${escape(company)} - CRM notification<br/>All scheduled times are shown in IST. Please contact your team for changes.</div></div></div>`;
}
module.exports = { escape, template };
