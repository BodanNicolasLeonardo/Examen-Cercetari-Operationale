// Transport Nodemailer (Gmail SMTP). Daca nu e configurat, emailurile sunt logate in consola.
const nodemailer = require('nodemailer');
const env = require('./env');

let transporter = null;

if (env.mail.enabled) {
  transporter = nodemailer.createTransport({
    host: env.mail.host,
    port: env.mail.port,
    secure: env.mail.port === 465, // true pentru 465, false pentru 587 (STARTTLS)
    auth: {
      user: env.mail.user,
      pass: env.mail.pass,
    },
  });
}

/**
 * Trimite un email. Daca SMTP nu e configurat, doar logheaza in consola (mod simulat).
 * @param {{to:string, subject:string, html:string, text?:string, attachments?:Array}} options
 */
async function sendMail(options) {
  if (!transporter) {
    console.log('\n[EMAIL SIMULAT] (configureaza MAIL_USER/MAIL_PASS pentru trimitere reala)');
    console.log(`  Catre:   ${options.to}`);
    console.log(`  Subiect: ${options.subject}`);
    if (options.attachments && options.attachments.length) {
      console.log(`  Atasamente: ${options.attachments.map((a) => a.filename).join(', ')}`);
    }
    console.log('');
    return { simulated: true };
  }

  return transporter.sendMail({
    from: env.mail.from,
    to: options.to,
    subject: options.subject,
    text: options.text,
    html: options.html,
    attachments: options.attachments || [],
  });
}

module.exports = { sendMail, transporter };
