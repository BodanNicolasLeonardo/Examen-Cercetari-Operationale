const express = require('express');
const router = express.Router();
const { requireLogin } = require('../middleware/auth');
const c = require('../controllers/notificationsController');

router.get('/', requireLogin, c.list);

module.exports = router;
