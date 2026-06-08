const bcrypt = require('bcryptjs');
const { query, queryOne } = require('../config/db');
const { dashboardPath } = require('../middleware/auth');

function sessionUser(u) {
  return { id: u.id, role: u.role, name: u.name, email: u.email };
}

exports.getLogin = (req, res) => {
  if (req.session.user) return res.redirect(dashboardPath(req.session.user.role));
  res.render('auth/login', { title: 'Autentificare' });
};

exports.postLogin = async (req, res) => {
  const { email, password } = req.body;
  const user = await queryOne('SELECT * FROM users WHERE email = ?', [email.trim().toLowerCase()]);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    req.flash('error', 'Email sau parolă incorecte.');
    return res.redirect('/auth/login');
  }
  if (!user.is_active) {
    req.flash('error', 'Contul tău este dezactivat. Contactează administratorul.');
    return res.redirect('/auth/login');
  }
  req.session.user = sessionUser(user);
  const dest = req.session.returnTo || dashboardPath(user.role);
  delete req.session.returnTo;
  req.flash('success', `Bine ai venit, ${user.name}!`);
  res.redirect(dest);
};

exports.getRegister = (req, res) => {
  if (req.session.user) return res.redirect(dashboardPath(req.session.user.role));
  res.render('auth/register', { title: 'Înregistrare', form: {} });
};

exports.postRegister = async (req, res) => {
  const { name, email, password, password2, phone, address, city, county } = req.body;
  const form = { name, email, phone, address, city, county };
  const errors = [];

  if (!name || name.trim().length < 3) errors.push('Numele trebuie să aibă minim 3 caractere.');
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) errors.push('Email invalid.');
  if (!password || password.length < 6) errors.push('Parola trebuie să aibă minim 6 caractere.');
  if (password !== password2) errors.push('Parolele nu coincid.');

  const exists = await queryOne('SELECT id FROM users WHERE email = ?', [(email || '').trim().toLowerCase()]);
  if (exists) errors.push('Există deja un cont cu acest email.');

  if (errors.length) {
    errors.forEach((e) => req.flash('error', e));
    return res.render('auth/register', { title: 'Înregistrare', form });
  }

  const hash = bcrypt.hashSync(password, 10);
  const result = await query(
    `INSERT INTO users (role, name, email, password_hash, phone, address, city, county)
     VALUES ('client', ?, ?, ?, ?, ?, ?, ?)`,
    [name.trim(), email.trim().toLowerCase(), hash, phone || null, address || null, city || null, county || null]
  );
  req.session.user = { id: result.insertId, role: 'client', name: name.trim(), email: email.trim().toLowerCase() };
  req.flash('success', 'Cont creat cu succes! Bine ai venit.');
  res.redirect('/client');
};

exports.logout = (req, res) => {
  req.session.destroy(() => res.redirect('/'));
};
