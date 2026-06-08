const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');
const c = require('../controllers/superadminController');

router.use(requireRole('superadmin'));

router.get('/', c.dashboard);
router.get('/owners', c.owners);
router.get('/owners/new', c.ownerNew);
router.post('/owners', c.ownerCreate);
router.get('/owners/:id/edit', c.ownerEdit);
router.post('/owners/:id', c.ownerUpdate);
router.post('/owners/:id/toggle', c.toggleActive);

module.exports = router;
