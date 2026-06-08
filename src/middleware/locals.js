// Injecteaza in toate view-urile: utilizatorul curent, mesajele flash, numarul de notificari necitite.
const { query } = require('../config/db');
const env = require('../config/env');

module.exports = async function locals(req, res, next) {
  res.locals.appName = env.app.name;
  res.locals.currentUser = req.session.user || null;
  res.locals.success = req.flash('success');
  res.locals.error = req.flash('error');
  res.locals.currentPath = req.path;
  res.locals.unreadCount = 0;

  if (req.session.user) {
    try {
      const rows = await query(
        'SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0',
        [req.session.user.id]
      );
      res.locals.unreadCount = rows[0].c;
    } catch (e) {
      // ignora (ex: DB indisponibil)
    }
  }
  next();
};
