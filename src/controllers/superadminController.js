const bcrypt = require('bcryptjs');
const { query, queryOne } = require('../config/db');

exports.dashboard = async (req, res) => {
  const stats = {
    owners: (await queryOne("SELECT COUNT(*) c FROM users WHERE role='admin'")).c,
    clients: (await queryOne("SELECT COUNT(*) c FROM users WHERE role='client'")).c,
    locations: (await queryOne('SELECT COUNT(*) c FROM locations')).c,
    reservations: (await queryOne('SELECT COUNT(*) c FROM reservations')).c,
    revenue: (await queryOne("SELECT COALESCE(SUM(total_price),0) s FROM reservations WHERE payment_status='paid'")).s,
  };
  const recent = await query(`
    SELECT res.*, l.name AS location_name, u.name AS client_name
    FROM reservations res JOIN locations l ON l.id = res.location_id JOIN users u ON u.id = res.client_id
    ORDER BY res.created_at DESC LIMIT 8
  `);
  res.render('superadmin/dashboard', { title: 'Dashboard superadmin', stats, recent });
};

exports.owners = async (req, res) => {
  const owners = await query(`
    SELECT u.*, p.company_name, p.tax_id,
      (SELECT COUNT(*) FROM locations l WHERE l.owner_id = u.id) AS location_count
    FROM users u LEFT JOIN owner_profiles p ON p.user_id = u.id
    WHERE u.role = 'admin' ORDER BY u.created_at DESC
  `);
  res.render('superadmin/owners', { title: 'Proprietari', owners });
};

exports.ownerNew = (req, res) => {
  res.render('superadmin/owner_form', { title: 'Proprietar nou', owner: null, profile: {} });
};

exports.ownerCreate = async (req, res) => {
  const b = req.body;
  const errors = [];
  if (!b.name || b.name.trim().length < 3) errors.push('Nume invalid.');
  if (!b.email || !/^\S+@\S+\.\S+$/.test(b.email)) errors.push('Email invalid.');
  if (!b.password || b.password.length < 6) errors.push('Parola trebuie să aibă minim 6 caractere.');
  const exists = await queryOne('SELECT id FROM users WHERE email = ?', [(b.email || '').trim().toLowerCase()]);
  if (exists) errors.push('Există deja un cont cu acest email.');
  if (errors.length) {
    errors.forEach((e) => req.flash('error', e));
    return res.render('superadmin/owner_form', { title: 'Proprietar nou', owner: null, profile: b });
  }

  const hash = bcrypt.hashSync(b.password, 10);
  const result = await query(
    `INSERT INTO users (role, name, email, password_hash, phone, address, city, county, is_active)
     VALUES ('admin', ?, ?, ?, ?, ?, ?, ?, 1)`,
    [b.name.trim(), b.email.trim().toLowerCase(), hash, b.phone || null, b.address || null, b.city || null, b.county || null]
  );
  const ownerId = result.insertId;
  await query(
    `INSERT INTO owner_profiles (user_id, company_name, tax_id, reg_number, iban, bank_name, billing_address)
     VALUES (?,?,?,?,?,?,?)`,
    [ownerId, b.company_name || null, b.tax_id || null, b.reg_number || null, b.iban || null, b.bank_name || null, b.billing_address || null]
  );
  await query('INSERT INTO invoice_counters (owner_id, series, last_number) VALUES (?, ?, 0)', [ownerId, 'FCT']);
  req.flash('success', 'Proprietar creat cu succes.');
  res.redirect('/superadmin/owners');
};

exports.ownerEdit = async (req, res) => {
  const owner = await queryOne("SELECT * FROM users WHERE id = ? AND role='admin'", [req.params.id]);
  if (!owner) return res.status(404).render('error', { title: 'Inexistent', message: 'Proprietarul nu a fost găsit.' });
  const profile = await queryOne('SELECT * FROM owner_profiles WHERE user_id = ?', [owner.id]) || {};
  res.render('superadmin/owner_form', { title: 'Editare proprietar', owner, profile });
};

exports.ownerUpdate = async (req, res) => {
  const owner = await queryOne("SELECT * FROM users WHERE id = ? AND role='admin'", [req.params.id]);
  if (!owner) { req.flash('error', 'Proprietar inexistent.'); return res.redirect('/superadmin/owners'); }
  const b = req.body;
  await query('UPDATE users SET name=?, phone=?, address=?, city=?, county=? WHERE id=?',
    [b.name.trim(), b.phone || null, b.address || null, b.city || null, b.county || null, owner.id]);
  if (b.password && b.password.length >= 6) {
    await query('UPDATE users SET password_hash=? WHERE id=?', [bcrypt.hashSync(b.password, 10), owner.id]);
  }
  await query(`
    INSERT INTO owner_profiles (user_id, company_name, tax_id, reg_number, iban, bank_name, billing_address)
    VALUES (?,?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE company_name=VALUES(company_name), tax_id=VALUES(tax_id), reg_number=VALUES(reg_number),
      iban=VALUES(iban), bank_name=VALUES(bank_name), billing_address=VALUES(billing_address)
  `, [owner.id, b.company_name || null, b.tax_id || null, b.reg_number || null, b.iban || null, b.bank_name || null, b.billing_address || null]);
  req.flash('success', 'Proprietar actualizat.');
  res.redirect('/superadmin/owners');
};

exports.toggleActive = async (req, res) => {
  const owner = await queryOne("SELECT * FROM users WHERE id = ? AND role='admin'", [req.params.id]);
  if (!owner) { req.flash('error', 'Proprietar inexistent.'); return res.redirect('/superadmin/owners'); }
  await query('UPDATE users SET is_active = ? WHERE id = ?', [owner.is_active ? 0 : 1, owner.id]);
  req.flash('success', owner.is_active ? 'Cont dezactivat.' : 'Cont activat.');
  res.redirect('/superadmin/owners');
};
