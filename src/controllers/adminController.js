const path = require('path');
const { query, queryOne } = require('../config/db');
const pricing = require('../services/pricing');
const pdf = require('../services/pdf');
const invoiceService = require('../services/invoice');
const { notifyBoth } = require('../services/notifications');
const env = require('../config/env');

// ---------- helperi ----------
async function loadOwnedLocation(locationId, ownerId) {
  return queryOne('SELECT * FROM locations WHERE id = ? AND owner_id = ?', [locationId, ownerId]);
}

async function loadOwnedReservation(reservationId, ownerId) {
  return queryOne(`
    SELECT res.*, l.name AS location_name, l.owner_id, l.address AS loc_address, l.city AS loc_city, l.county AS loc_county,
           u.name AS client_name, u.email AS client_email, u.phone AS client_phone, u.address AS client_address,
           u.city AS client_city, u.county AS client_county
    FROM reservations res
    JOIN locations l ON l.id = res.location_id
    JOIN users u ON u.id = res.client_id
    WHERE res.id = ? AND l.owner_id = ?
  `, [reservationId, ownerId]);
}

async function recordDocument({ reservationId = null, locationId = null, type, series = null, number = null, filePath }) {
  await query(
    `INSERT INTO documents (reservation_id, location_id, type, series, number, file_path) VALUES (?,?,?,?,?,?)`,
    [reservationId, locationId, type, series, number, path.basename(filePath)]
  );
}

// ---------- DASHBOARD ----------
exports.dashboard = async (req, res) => {
  const ownerId = req.session.user.id;
  await query(
    `UPDATE reservations res JOIN locations l ON l.id = res.location_id
     SET res.status='completed'
     WHERE l.owner_id = ? AND res.status='confirmed' AND res.payment_status='paid' AND res.end_date < CURDATE()`,
    [ownerId]
  );

  const all = await query(`
    SELECT res.*, l.name AS location_name, u.name AS client_name
    FROM reservations res
    JOIN locations l ON l.id = res.location_id
    JOIN users u ON u.id = res.client_id
    WHERE l.owner_id = ?
    ORDER BY res.start_date DESC
  `, [ownerId]);

  const today = new Date().toISOString().slice(0, 10);
  const past = all.filter((r) => r.end_date < today);
  const current = all.filter((r) => r.start_date <= today && r.end_date >= today);
  const future = all.filter((r) => r.start_date > today);

  const stats = {
    locations: (await queryOne('SELECT COUNT(*) c FROM locations WHERE owner_id = ?', [ownerId])).c,
    pending: all.filter((r) => r.status === 'pending').length,
    revenue: all.filter((r) => r.payment_status === 'paid').reduce((s, r) => s + Number(r.total_price), 0),
    upcoming: future.filter((r) => r.status === 'confirmed').length,
  };

  res.render('admin/dashboard', { title: 'Dashboard proprietar', past, current, future, stats });
};

// ---------- LOCATII ----------
exports.locations = async (req, res) => {
  const ownerId = req.session.user.id;
  const locations = await query(`
    SELECT l.*,
      (SELECT COUNT(*) FROM reservations r WHERE r.location_id = l.id) AS res_count,
      (SELECT ROUND(AVG(rating),1) FROM reviews rv WHERE rv.location_id = l.id) AS avg_rating
    FROM locations l WHERE l.owner_id = ? ORDER BY l.created_at DESC
  `, [ownerId]);
  res.render('admin/locations', { title: 'Locațiile mele', locations });
};

exports.locationNew = async (req, res) => {
  const tags = await query('SELECT * FROM tags ORDER BY name');
  res.render('admin/location_form', { title: 'Locație nouă', location: null, locationTags: [], tags });
};

exports.locationCreate = async (req, res) => {
  const ownerId = req.session.user.id;
  const b = req.body;
  const cover = req.files && req.files.length ? '/uploads/' + req.files[0].filename : null;

  const result = await query(`
    INSERT INTO locations (owner_id, name, description, address, county, city, country, capacity, base_price, weekend_price, status, cover_image)
    VALUES (?,?,?,?,?,?,?,?,?,?, ?, ?)
  `, [ownerId, b.name, b.description || null, b.address || null, b.county || null, b.city || null, b.country || 'Romania',
    parseInt(b.capacity, 10) || 0, parseFloat(b.base_price) || 0, parseFloat(b.weekend_price) || 0,
    b.status === 'blocked' ? 'blocked' : 'active', cover]);

  const locationId = result.insertId;
  await saveImagesAndTags(locationId, req);
  req.flash('success', 'Locație creată cu succes.');
  res.redirect('/admin/locations/' + locationId);
};

exports.locationEdit = async (req, res) => {
  const location = await loadOwnedLocation(req.params.id, req.session.user.id);
  if (!location) return res.status(404).render('error', { title: 'Inexistent', message: 'Locația nu a fost găsită.' });
  const tags = await query('SELECT * FROM tags ORDER BY name');
  const locTags = await query('SELECT tag_id FROM location_tags WHERE location_id = ?', [location.id]);
  res.render('admin/location_form', {
    title: 'Editare locație', location, locationTags: locTags.map((t) => t.tag_id), tags,
  });
};

exports.locationUpdate = async (req, res) => {
  const location = await loadOwnedLocation(req.params.id, req.session.user.id);
  if (!location) { req.flash('error', 'Locație inexistentă.'); return res.redirect('/admin/locations'); }
  const b = req.body;
  const cover = req.files && req.files.length ? '/uploads/' + req.files[0].filename : location.cover_image;

  await query(`
    UPDATE locations SET name=?, description=?, address=?, county=?, city=?, country=?, capacity=?, base_price=?, weekend_price=?, status=?, cover_image=?
    WHERE id=?
  `, [b.name, b.description || null, b.address || null, b.county || null, b.city || null, b.country || 'Romania',
    parseInt(b.capacity, 10) || 0, parseFloat(b.base_price) || 0, parseFloat(b.weekend_price) || 0,
    b.status === 'blocked' ? 'blocked' : 'active', cover, location.id]);

  // taguri: resetează și re-adaugă
  await query('DELETE FROM location_tags WHERE location_id = ?', [location.id]);
  await saveImagesAndTags(location.id, req);
  req.flash('success', 'Locație actualizată.');
  res.redirect('/admin/locations/' + location.id);
};

async function saveImagesAndTags(locationId, req) {
  // imagini galerie suplimentare (orice fisier in plus fata de cover)
  if (req.files && req.files.length) {
    for (const f of req.files) {
      await query('INSERT INTO location_images (location_id, file_path) VALUES (?,?)', [locationId, '/uploads/' + f.filename]);
    }
  }
  // taguri
  let tagIds = req.body.tags || [];
  if (!Array.isArray(tagIds)) tagIds = [tagIds];
  for (const t of tagIds) {
    await query('INSERT IGNORE INTO location_tags (location_id, tag_id) VALUES (?,?)', [locationId, parseInt(t, 10)]);
  }
}

exports.toggleBlock = async (req, res) => {
  const location = await loadOwnedLocation(req.params.id, req.session.user.id);
  if (!location) { req.flash('error', 'Locație inexistentă.'); return res.redirect('/admin/locations'); }
  const newStatus = location.status === 'active' ? 'blocked' : 'active';
  await query('UPDATE locations SET status=? WHERE id=?', [newStatus, location.id]);
  req.flash('success', newStatus === 'blocked' ? 'Locația a fost blocată.' : 'Locația a fost reactivată.');
  res.redirect('/admin/locations/' + location.id);
};

// ---------- MANAGE (pricing + blocked dates) ----------
exports.locationManage = async (req, res) => {
  const location = await loadOwnedLocation(req.params.id, req.session.user.id);
  if (!location) return res.status(404).render('error', { title: 'Inexistent', message: 'Locația nu a fost găsită.' });
  const rules = await query('SELECT * FROM pricing_rules WHERE location_id = ? ORDER BY rule_type', [location.id]);
  const blocked = await query('SELECT * FROM blocked_dates WHERE location_id = ? ORDER BY date', [location.id]);
  const images = await query('SELECT * FROM location_images WHERE location_id = ?', [location.id]);
  const tags = await query('SELECT t.name FROM tags t JOIN location_tags lt ON lt.tag_id=t.id WHERE lt.location_id=?', [location.id]);
  res.render('admin/location_manage', { title: 'Administrare: ' + location.name, location, rules, blocked, images, tags });
};

exports.addPricingRule = async (req, res) => {
  const location = await loadOwnedLocation(req.params.id, req.session.user.id);
  if (!location) { req.flash('error', 'Locație inexistentă.'); return res.redirect('/admin/locations'); }
  const b = req.body;
  if (b.rule_type === 'season') {
    await query(`INSERT INTO pricing_rules (location_id, rule_type, label, start_date, end_date, price) VALUES (?, 'season', ?, ?, ?, ?)`,
      [location.id, b.label || 'Sezon', b.start_date, b.end_date, parseFloat(b.price) || 0]);
  } else {
    await query(`INSERT INTO pricing_rules (location_id, rule_type, label, min_days, price) VALUES (?, 'duration', ?, ?, ?)`,
      [location.id, b.label || 'Durată', parseInt(b.min_days, 10) || 1, parseFloat(b.price) || 0]);
  }
  req.flash('success', 'Regulă de preț adăugată.');
  res.redirect('/admin/locations/' + location.id + '/manage');
};

exports.deletePricingRule = async (req, res) => {
  const ownerId = req.session.user.id;
  await query(`DELETE pr FROM pricing_rules pr JOIN locations l ON l.id = pr.location_id
               WHERE pr.id = ? AND l.owner_id = ?`, [req.params.ruleId, ownerId]);
  req.flash('success', 'Regulă ștearsă.');
  res.redirect('/admin/locations/' + req.params.id + '/manage');
};

exports.addBlockedDate = async (req, res) => {
  const location = await loadOwnedLocation(req.params.id, req.session.user.id);
  if (!location) { req.flash('error', 'Locație inexistentă.'); return res.redirect('/admin/locations'); }
  const { date, end_date, reason } = req.body;
  const dates = end_date && end_date >= date ? pricing.datesInRange(date, end_date) : [date];
  for (const d of dates) {
    await query('INSERT IGNORE INTO blocked_dates (location_id, date, reason) VALUES (?,?,?)', [location.id, d, reason || null]);
  }
  req.flash('success', 'Zile blocate adăugate.');
  res.redirect('/admin/locations/' + location.id + '/manage');
};

exports.deleteBlockedDate = async (req, res) => {
  const ownerId = req.session.user.id;
  await query(`DELETE bd FROM blocked_dates bd JOIN locations l ON l.id = bd.location_id
               WHERE bd.id = ? AND l.owner_id = ?`, [req.params.blockId, ownerId]);
  req.flash('success', 'Blocare eliminată.');
  res.redirect('/admin/locations/' + req.params.id + '/manage');
};

// ---------- REZERVARI (cereri) ----------
exports.reservations = async (req, res) => {
  const ownerId = req.session.user.id;
  const reservations = await query(`
    SELECT res.*, l.name AS location_name, u.name AS client_name, u.email AS client_email,
           (SELECT COUNT(*) FROM documents d WHERE d.reservation_id = res.id AND d.type='invoice') AS has_invoice,
           (SELECT COUNT(*) FROM documents d WHERE d.reservation_id = res.id AND d.type='contract') AS has_contract
    FROM reservations res
    JOIN locations l ON l.id = res.location_id
    JOIN users u ON u.id = res.client_id
    WHERE l.owner_id = ?
    ORDER BY FIELD(res.status,'pending','confirmed','completed','cancelled','rejected'), res.start_date
  `, [ownerId]);
  res.render('admin/reservations', { title: 'Cereri de rezervare', reservations });
};

exports.confirmReservation = async (req, res) => {
  const r = await loadOwnedReservation(req.params.id, req.session.user.id);
  if (!r) { req.flash('error', 'Rezervare inexistentă.'); return res.redirect('/admin/reservations'); }
  if (r.status !== 'pending') { req.flash('error', 'Doar cererile în așteptare pot fi confirmate.'); return res.redirect('/admin/reservations'); }

  await query("UPDATE reservations SET status='confirmed' WHERE id=?", [r.id]);
  const client = await queryOne('SELECT * FROM users WHERE id = ?', [r.client_id]);
  await notifyBoth(client, 'Rezervare confirmată',
    `Rezervarea pentru "${r.location_name}" (${r.start_date}) a fost confirmată. Poți efectua plata.`,
    '/client/reservations/' + r.id,
    `<p>Vești bune! Rezervarea ta pentru <b>${r.location_name}</b> (${r.start_date} → ${r.end_date}) a fost <b>confirmată</b>.</p>
     <p>Total: ${r.total_price} RON</p>
     <p><a href="${env.app.url}/client/reservations/${r.id}/pay">Efectuează plata</a></p>`);
  req.flash('success', 'Rezervare confirmată. Clientul a fost notificat.');
  res.redirect('/admin/reservations');
};

exports.rejectReservation = async (req, res) => {
  const r = await loadOwnedReservation(req.params.id, req.session.user.id);
  if (!r) { req.flash('error', 'Rezervare inexistentă.'); return res.redirect('/admin/reservations'); }
  if (r.status !== 'pending') { req.flash('error', 'Doar cererile în așteptare pot fi respinse.'); return res.redirect('/admin/reservations'); }

  await query("UPDATE reservations SET status='rejected' WHERE id=?", [r.id]);
  const client = await queryOne('SELECT * FROM users WHERE id = ?', [r.client_id]);
  await notifyBoth(client, 'Rezervare respinsă',
    `Cererea pentru "${r.location_name}" (${r.start_date}) a fost respinsă.`,
    '/client/reservations/' + r.id,
    `<p>Ne pare rău, cererea ta pentru <b>${r.location_name}</b> (${r.start_date}) a fost respinsă de proprietar.</p>`);
  req.flash('success', 'Rezervare respinsă. Clientul a fost notificat.');
  res.redirect('/admin/reservations');
};

// ---------- GENERARE DOCUMENTE ----------
async function fetchDocData(reservation, ownerId) {
  const location = await queryOne('SELECT * FROM locations WHERE id = ?', [reservation.location_id]);
  const owner = await queryOne('SELECT * FROM users WHERE id = ?', [ownerId]);
  const ownerProfile = await queryOne('SELECT * FROM owner_profiles WHERE user_id = ?', [ownerId]);
  const client = await queryOne('SELECT * FROM users WHERE id = ?', [reservation.client_id]);
  return { location, owner, ownerProfile, client };
}

exports.generateInvoice = async (req, res) => {
  const ownerId = req.session.user.id;
  const r = await loadOwnedReservation(req.params.id, ownerId);
  if (!r) { req.flash('error', 'Rezervare inexistentă.'); return res.redirect('/admin/reservations'); }
  if (!['confirmed', 'completed'].includes(r.status)) {
    req.flash('error', 'Factura se generează doar după confirmarea rezervării.');
    return res.redirect('/admin/reservations');
  }
  const { location, owner, ownerProfile, client } = await fetchDocData(r, ownerId);
  const { series, number } = await invoiceService.nextInvoiceNumber(ownerId);
  const filePath = await pdf.generateInvoice({ reservation: r, location, owner, ownerProfile, client, series, number });
  await recordDocument({ reservationId: r.id, locationId: r.location_id, type: 'invoice', series, number, filePath });
  res.download(filePath, `factura-${series}-${number}.pdf`);
};

exports.generateContract = async (req, res) => {
  const ownerId = req.session.user.id;
  const r = await loadOwnedReservation(req.params.id, ownerId);
  if (!r) { req.flash('error', 'Rezervare inexistentă.'); return res.redirect('/admin/reservations'); }
  if (!['confirmed', 'completed'].includes(r.status)) {
    req.flash('error', 'Contractul se generează doar după confirmarea rezervării.');
    return res.redirect('/admin/reservations');
  }
  const { location, owner, ownerProfile, client } = await fetchDocData(r, ownerId);
  const series = 'CTR';
  const number = r.id;
  const filePath = await pdf.generateContract({ reservation: r, location, owner, ownerProfile, client, series, number });
  await recordDocument({ reservationId: r.id, locationId: r.location_id, type: 'contract', series, number, filePath });
  res.download(filePath, `contract-${r.id}.pdf`);
};

exports.generateOffer = async (req, res) => {
  const ownerId = req.session.user.id;
  const location = await loadOwnedLocation(req.params.id, ownerId);
  if (!location) { req.flash('error', 'Locație inexistentă.'); return res.redirect('/admin/locations'); }
  const owner = await queryOne('SELECT * FROM users WHERE id = ?', [ownerId]);
  const ownerProfile = await queryOne('SELECT * FROM owner_profiles WHERE user_id = ?', [ownerId]);
  const tags = await query('SELECT t.* FROM tags t JOIN location_tags lt ON lt.tag_id=t.id WHERE lt.location_id=?', [location.id]);
  const filePath = await pdf.generateOffer({ location, owner, ownerProfile, tags });
  await recordDocument({ locationId: location.id, type: 'offer', filePath });
  res.download(filePath, `oferta-${location.name}.pdf`);
};

exports.generatePoster = async (req, res) => {
  const ownerId = req.session.user.id;
  const location = await loadOwnedLocation(req.params.id, ownerId);
  if (!location) { req.flash('error', 'Locație inexistentă.'); return res.redirect('/admin/locations'); }
  const owner = await queryOne('SELECT * FROM users WHERE id = ?', [ownerId]);
  const ownerProfile = await queryOne('SELECT * FROM owner_profiles WHERE user_id = ?', [ownerId]);
  const tags = await query('SELECT t.* FROM tags t JOIN location_tags lt ON lt.tag_id=t.id WHERE lt.location_id=?', [location.id]);
  const filePath = await pdf.generatePoster({ location, owner, ownerProfile, tags });
  await recordDocument({ locationId: location.id, type: 'poster', filePath });
  res.download(filePath, `afis-${location.name}.pdf`);
};

// ---------- RAPORT ----------
exports.report = async (req, res) => {
  const ownerId = req.session.user.id;
  const from = req.query.from || new Date(new Date().getFullYear(), 0, 1).toISOString().slice(0, 10);
  const to = req.query.to || new Date().toISOString().slice(0, 10);

  const rows = await query(`
    SELECT res.*, l.name AS location_name, u.name AS client_name
    FROM reservations res
    JOIN locations l ON l.id = res.location_id
    JOIN users u ON u.id = res.client_id
    WHERE l.owner_id = ? AND res.start_date BETWEEN ? AND ?
    ORDER BY res.start_date
  `, [ownerId, from, to]);

  const summary = {
    count: rows.length,
    confirmed: rows.filter((r) => ['confirmed', 'completed'].includes(r.status)).length,
    cancelled: rows.filter((r) => ['cancelled', 'rejected'].includes(r.status)).length,
    revenue: rows.filter((r) => r.payment_status === 'paid').reduce((s, r) => s + Number(r.total_price), 0),
  };
  res.render('admin/report', { title: 'Raport închirieri', rows, summary, from, to });
};

// ---------- PROFIL FACTURARE ----------
exports.profile = async (req, res) => {
  const ownerId = req.session.user.id;
  const profile = await queryOne('SELECT * FROM owner_profiles WHERE user_id = ?', [ownerId]) || {};
  const user = await queryOne('SELECT * FROM users WHERE id = ?', [ownerId]);
  res.render('admin/profile', { title: 'Date de facturare', profile, user });
};

exports.profileUpdate = async (req, res) => {
  const ownerId = req.session.user.id;
  const b = req.body;
  await query(`
    INSERT INTO owner_profiles (user_id, company_name, tax_id, reg_number, iban, bank_name, billing_address)
    VALUES (?,?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE company_name=VALUES(company_name), tax_id=VALUES(tax_id), reg_number=VALUES(reg_number),
      iban=VALUES(iban), bank_name=VALUES(bank_name), billing_address=VALUES(billing_address)
  `, [ownerId, b.company_name || null, b.tax_id || null, b.reg_number || null, b.iban || null, b.bank_name || null, b.billing_address || null]);
  await query('UPDATE users SET phone=?, address=?, city=?, county=? WHERE id=?',
    [b.phone || null, b.address || null, b.city || null, b.county || null, ownerId]);
  req.flash('success', 'Date de facturare salvate.');
  res.redirect('/admin/profile');
};
