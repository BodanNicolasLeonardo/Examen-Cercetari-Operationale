const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');
const c = require('../controllers/clientController');

router.use(requireRole('client'));

router.get('/', c.dashboard);
router.post('/reservations', c.createReservation);
router.get('/reservations/:id', c.reservationDetail);
router.post('/reservations/:id/cancel', c.cancelReservation);
router.get('/reservations/:id/pay', c.payGet);
router.post('/reservations/:id/pay', c.payPost);
router.get('/reservations/:id/download', c.downloadReservation);
router.post('/reservations/:id/review', c.addReview);

module.exports = router;
