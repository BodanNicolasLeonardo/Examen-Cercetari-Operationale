const path = require('path');
const { query, queryOne, pool } = require('../config/db');
const pricing = require('../services/pricing');
const pdf = require('../services/pdf');
const { notifyBoth } = require('../services/notifications');
const env = require('../config/env');

// Marcheaza ca finalizate rezervarile confirmate+platite cu data trecuta.
async function autoComplete() {
  await query(
    `UPDATE reservations SET status='completed'
     WHERE status='confirmed' AND payment_status='paid' AND end_date < CURDATE()`
  );
}

// Incarca o rezervare completa si verifica apartenenta la client.
async function loadOwnedReservation(reservationId, clientId) {
  const r = await queryOne(`
    SELECT res.*, l.name AS location_name, l.address, l.city, l.county, l.cover_image,
           l.owner_id, u.name AS owner_name, u.email AS owner_email
    FROM reservations res
    JOIN locations l ON l.id = res.location_id
    JOIN users u ON u.id = l.owner_id
    WHERE res.id = ? AND res.client_id = ?
  `, [reservationId, clientId]);
  return r;
}

// Dashboard client: istoric rezervari (trecut / curent / viitor)
exports.dashboard = async (req, res) => {
  await autoComplete();
  const clientId = req.session.user.id;
  const reservations = await query(`
    SELECT res.*, l.name AS location_name, l.city, l.county, l.cover_image,
           (SELECT id FROM reviews rv WHERE rv.reservation_id = res.id) AS review_id
    FROM reservations res
    JOIN locations l ON l.id = res.location_id
    WHERE res.client_id = ?
    ORDER BY res.start_date DESC
  `, [clientId]);

  const stats = {
    total: reservations.length,
    pending: reservations.filter((r) => r.status === 'pending').length,
    confirmed: reservations.filter((r) => r.status === 'confirmed').length,
    completed: reservations.filter((r) => r.status === 'completed').length,
  };

  res.render('client/dashboard', { title: 'Rezervările mele', reservations, stats });
};

// Creare cerere de rezervare
exports.createReservation = async (req, res) => {
  const clientId = req.session.user.id;
  const { location_id, start_date, end_date, guests, activity_tag } = req.body;

  const location = await queryOne('SELECT * FROM locations WHERE id = ?', [location_id]);
  if (!location) { req.flash('error', 'Locația nu există.'); return res.redirect('/locations'); }
  if (location.status !== 'active') {
    req.flash('error', 'Locația este indisponibilă.');
    return res.redirect('/locations/' + location_id);
  }
  if (!start_date || !end_date || end_date < start_date) {
    req.flash('error', 'Interval de date invalid.');
    return res.redirect('/locations/' + location_id);
  }

  // verifica disponibilitate
  const avail = await pricing.checkAvailability(location_id, start_date, end_date);
  if (!avail.available) {
    req.flash('error', 'Intervalul ales conține zile indisponibile: ' + avail.conflicts.join(', '));
    return res.redirect('/locations/' + location_id);
  }

  // calcul pret
  const rules = await query('SELECT * FROM pricing_rules WHERE location_id = ?', [location_id]);
  const priceInfo = pricing.computePrice(location, rules, start_date, end_date);

  const result = await query(`
    INSERT INTO reservations (location_id, client_id, start_date, end_date, num_days, guests, activity_tag, status, total_price, payment_status)
    VALUES (?,?,?,?,?,?,?, 'pending', ?, 'unpaid')
  `, [location_id, clientId, start_date, end_date, priceInfo.days, parseInt(guests, 10) || 1, activity_tag || null, priceInfo.total]);

  // notifica proprietarul
  const owner = await queryOne('SELECT * FROM users WHERE id = ?', [location.owner_id]);
  await notifyBoth(
    owner,
    'Cerere nouă de rezervare',
    `${req.session.user.name} dorește să rezerve "${location.name}" (${start_date} → ${end_date}).`,
    '/admin/reservations',
    `<p>Ai o cerere nouă de rezervare pentru <b>${location.name}</b>.</p>
     <p>Perioada: ${start_date} → ${end_date}<br>Client: ${req.session.user.name}<br>Total: ${priceInfo.total} RON</p>
     <p><a href="${env.app.url}/admin/reservations">Vezi cererea</a></p>`
  );

  req.flash('success', 'Cererea de rezervare a fost trimisă! Vei fi notificat când proprietarul răspunde.');
  res.redirect('/client/reservations/' + result.insertId);
};

// Detaliu rezervare
exports.reservationDetail = async (req, res) => {
  const r = await loadOwnedReservation(req.params.id, req.session.user.id);
  if (!r) return res.status(404).render('error', { title: 'Inexistent', message: 'Rezervarea nu a fost găsită.' });
  const documents = await query('SELECT * FROM documents WHERE reservation_id = ?', [r.id]);
  const review = await queryOne('SELECT * FROM reviews WHERE reservation_id = ?', [r.id]);
  res.render('client/reservation_detail', { title: 'Rezervare #' + r.id, r, documents, review });
};

// Anulare rezervare
exports.cancelReservation = async (req, res) => {
  const r = await loadOwnedReservation(req.params.id, req.session.user.id);
  if (!r) { req.flash('error', 'Rezervare inexistentă.'); return res.redirect('/client'); }
  if (!['pending', 'confirmed'].includes(r.status)) {
    req.flash('error', 'Această rezervare nu poate fi anulată.');
    return res.redirect('/client/reservations/' + r.id);
  }
  await query("UPDATE reservations SET status='cancelled', cancelled_by='client' WHERE id = ?", [r.id]);

  const owner = await queryOne('SELECT * FROM users WHERE id = ?', [r.owner_id]);
  await notifyBoth(
    owner, 'Rezervare anulată',
    `${req.session.user.name} a anulat rezervarea pentru "${r.location_name}" (${r.start_date}).`,
    '/admin/reservations',
    `<p>Rezervarea pentru <b>${r.location_name}</b> din ${r.start_date} a fost anulată de client.</p>`
  );
  req.flash('success', 'Rezervarea a fost anulată.');
  res.redirect('/client/reservations/' + r.id);
};

// Pagina de plata (checkout mock)
exports.payGet = async (req, res) => {
  const r = await loadOwnedReservation(req.params.id, req.session.user.id);
  if (!r) return res.status(404).render('error', { title: 'Inexistent', message: 'Rezervarea nu a fost găsită.' });
  if (r.status !== 'confirmed' || r.payment_status === 'paid') {
    req.flash('error', 'Această rezervare nu necesită plată.');
    return res.redirect('/client/reservations/' + r.id);
  }
  res.render('client/pay', { title: 'Plată rezervare', r });
};

// Procesare plata (mock)
exports.payPost = async (req, res) => {
  const r = await loadOwnedReservation(req.params.id, req.session.user.id);
  if (!r) { req.flash('error', 'Rezervare inexistentă.'); return res.redirect('/client'); }
  if (r.status !== 'confirmed' || r.payment_status === 'paid') {
    req.flash('error', 'Plata nu este necesară.');
    return res.redirect('/client/reservations/' + r.id);
  }

  const ref = 'TXN-' + Date.now();
  await query(
    `INSERT INTO payments (reservation_id, amount, method, status, transaction_ref, paid_at)
     VALUES (?,?,?, 'paid', ?, NOW())`,
    [r.id, r.total_price, 'card (simulat)', ref]
  );
  await query("UPDATE reservations SET payment_status='paid' WHERE id = ?", [r.id]);

  // notifica proprietarul
  const owner = await queryOne('SELECT * FROM users WHERE id = ?', [r.owner_id]);
  await notifyBoth(
    owner, 'Plată primită',
    `Plata pentru rezervarea #${r.id} (${r.location_name}) a fost efectuată.`,
    '/admin/reservations',
    `<p>Clientul a achitat ${r.total_price} RON pentru rezervarea #${r.id} (${r.location_name}).</p>`
  );
  req.flash('success', 'Plată efectuată cu succes! (simulat) Referință: ' + ref);
  res.redirect('/client/reservations/' + r.id);
};

// Descarcare confirmare rezervare (PDF)
exports.downloadReservation = async (req, res) => {
  const r = await loadOwnedReservation(req.params.id, req.session.user.id);
  if (!r) return res.status(404).render('error', { title: 'Inexistent', message: 'Rezervarea nu a fost găsită.' });

  const location = await queryOne('SELECT * FROM locations WHERE id = ?', [r.location_id]);
  const owner = await queryOne('SELECT * FROM users WHERE id = ?', [r.owner_id]);
  const client = await queryOne('SELECT * FROM users WHERE id = ?', [r.client_id]);

  const filePath = await pdf.generateReservationPdf({ reservation: r, location, owner, client });
  await query(
    `INSERT INTO documents (reservation_id, location_id, type, file_path) VALUES (?,?, 'reservation', ?)`,
    [r.id, r.location_id, path.basename(filePath)]
  );
  res.download(filePath, `rezervare-${r.id}.pdf`);
};

// Adaugare recenzie (doar pentru rezervari finalizate)
exports.addReview = async (req, res) => {
  const r = await loadOwnedReservation(req.params.id, req.session.user.id);
  if (!r) { req.flash('error', 'Rezervare inexistentă.'); return res.redirect('/client'); }
  if (r.status !== 'completed') {
    req.flash('error', 'Poți lăsa recenzie doar pentru rezervări finalizate (din istoric).');
    return res.redirect('/client/reservations/' + r.id);
  }
  const existing = await queryOne('SELECT id FROM reviews WHERE reservation_id = ?', [r.id]);
  if (existing) {
    req.flash('error', 'Ai lăsat deja o recenzie pentru această rezervare.');
    return res.redirect('/client/reservations/' + r.id);
  }
  const rating = Math.max(1, Math.min(5, parseInt(req.body.rating, 10) || 5));
  await query(
    'INSERT INTO reviews (location_id, client_id, reservation_id, rating, comment) VALUES (?,?,?,?,?)',
    [r.location_id, r.client_id, r.id, rating, (req.body.comment || '').trim() || null]
  );
  req.flash('success', 'Mulțumim pentru recenzie!');
  res.redirect('/client/reservations/' + r.id);
};
