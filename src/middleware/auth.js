// Middleware de autentificare si autorizare pe roluri.

// Necesita utilizator logat.
function requireLogin(req, res, next) {
  if (!req.session.user) {
    req.flash('error', 'Trebuie sa fii autentificat pentru a accesa aceasta pagina.');
    req.session.returnTo = req.originalUrl;
    return res.redirect('/auth/login');
  }
  next();
}

// Necesita unul dintre rolurile date. Ex: requireRole('admin'), requireRole('admin','superadmin')
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session.user) {
      req.flash('error', 'Trebuie sa fii autentificat.');
      req.session.returnTo = req.originalUrl;
      return res.redirect('/auth/login');
    }
    if (!roles.includes(req.session.user.role)) {
      return res.status(403).render('error', {
        title: 'Acces interzis',
        message: 'Nu ai permisiunea de a accesa aceasta sectiune.',
      });
    }
    next();
  };
}

// Redirectioneaza utilizatorul logat catre dashboard-ul potrivit rolului.
function dashboardPath(role) {
  if (role === 'superadmin') return '/superadmin';
  if (role === 'admin') return '/admin';
  return '/client';
}

module.exports = { requireLogin, requireRole, dashboardPath };
