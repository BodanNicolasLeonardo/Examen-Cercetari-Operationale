const express = require('express');
const router = express.Router();
const c = require('../controllers/publicController');

router.get('/', c.home);
router.get('/locations', c.locations);
router.get('/locations/:id', c.locationDetail);

module.exports = router;
