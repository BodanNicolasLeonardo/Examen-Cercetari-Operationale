const { query } = require('../config/db');

exports.list = async (req, res) => {
  const userId = req.session.user.id;
  const notifications = await query(
    'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100',
    [userId]
  );
  // marcheaza toate ca citite la vizualizare
  await query('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0', [userId]);
  res.render('notifications', { title: 'Notificări', notifications });
};

module.exports = exports;
