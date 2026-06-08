// Notificari: in platforma (tabel notifications) + email (Nodemailer/Gmail, optional).
const { pool } = require('../config/db');
const { sendMail } = require('../config/mail');
const env = require('../config/env');

/**
 * Creeaza o notificare in platforma pentru un utilizator.
 */
async function notifyInApp(userId, title, message, link = null) {
  await pool.execute(
    'INSERT INTO notifications (user_id, title, message, link) VALUES (?,?,?,?)',
    [userId, title, message, link]
  );
}

/**
 * Trimite un email simplu (cu template HTML de baza).
 */
async function notifyEmail(to, subject, bodyHtml, attachments = []) {
  const html = `
  <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;border:1px solid #eee;border-radius:8px;overflow:hidden">
    <div style="background:#7b2ff7;color:#fff;padding:16px 24px;font-size:18px;font-weight:bold">${env.app.name}</div>
    <div style="padding:24px;color:#333;line-height:1.6">${bodyHtml}</div>
    <div style="padding:16px 24px;background:#fafafa;color:#888;font-size:12px">
      Acest mesaj a fost trimis automat de platforma ${env.app.name}.
    </div>
  </div>`;
  try {
    await sendMail({ to, subject, html, attachments });
  } catch (err) {
    console.error('Eroare trimitere email:', err.message);
  }
}

/**
 * Notifica un utilizator atat in platforma cat si pe email.
 */
async function notifyBoth(user, title, message, link, emailHtml, attachments = []) {
  await notifyInApp(user.id, title, message, link);
  if (user.email) {
    await notifyEmail(user.email, title, emailHtml || `<p>${message}</p>`, attachments);
  }
}

module.exports = { notifyInApp, notifyEmail, notifyBoth };
