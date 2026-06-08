const path = require('path');
const fs = require('fs');
const { queryOne } = require('../config/db');
const { DOCS_DIR } = require('../services/pdf');

// Descarca un document, cu verificarea drepturilor de acces.
exports.download = async (req, res) => {
  const user = req.session.user;
  if (!user) { req.flash('error', 'Autentificare necesară.'); return res.redirect('/auth/login'); }

  const doc = await queryOne('SELECT * FROM documents WHERE id = ?', [req.params.id]);
  if (!doc) return res.status(404).render('error', { title: 'Inexistent', message: 'Documentul nu a fost găsit.' });

  // verificare acces
  let allowed = user.role === 'superadmin';
  if (!allowed && doc.reservation_id) {
    const r = await queryOne(`
      SELECT res.client_id, l.owner_id FROM reservations res
      JOIN locations l ON l.id = res.location_id WHERE res.id = ?`, [doc.reservation_id]);
    if (r && (r.client_id === user.id || r.owner_id === user.id)) allowed = true;
  } else if (!allowed && doc.location_id) {
    const l = await queryOne('SELECT owner_id FROM locations WHERE id = ?', [doc.location_id]);
    if (l && l.owner_id === user.id) allowed = true;
  }
  if (!allowed) return res.status(403).render('error', { title: 'Acces interzis', message: 'Nu ai acces la acest document.' });

  const filePath = path.join(DOCS_DIR, doc.file_path);
  if (!fs.existsSync(filePath)) {
    return res.status(404).render('error', { title: 'Fișier lipsă', message: 'Fișierul documentului nu mai există.' });
  }
  res.download(filePath);
};

module.exports = exports;
