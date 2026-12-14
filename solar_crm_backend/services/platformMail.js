const nodemailer = require('nodemailer');
// Platform security/OTP/subscription mail uses the platform sender independently
// of a customer's optional business mailbox. Never use this for customer mail.
function mailer() {
  if (!process.env.MAIL_HOST || !process.env.MAIL_USER || !process.env.MAIL_PASS) throw Object.assign(Error('Platform email is not configured.'), {
    code: 'PLATFORM_MAIL_NOT_CONFIGURED'
  });
  const port = Number(process.env.MAIL_PORT || 587),
    transport = nodemailer.createTransport({
      host: process.env.MAIL_HOST,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: {
        user: process.env.MAIL_USER,
        pass: process.env.MAIL_PASS
      },
      connectionTimeout: 10000,
      socketTimeout: 20000
    });
  return {
    company: 'SolOps',
    send: payload => transport.sendMail({
      ...payload,
      from: process.env.MAIL_FROM || {
        name: 'SolOps',
        address: process.env.MAIL_USER
      }
    })
  };
}
module.exports = {
  mailer
};
