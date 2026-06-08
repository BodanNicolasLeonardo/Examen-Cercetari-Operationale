const express = require('express');
const router = express.Router();
const { requireLogin } = require('../middleware/auth');
const c = require('../controllers/documentsController');

router.get('/:id', requireLogin, c.download);

module.exports = router;
