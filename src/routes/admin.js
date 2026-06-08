const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');
const upload = require('../middleware/upload');
const c = require('../controllers/adminController');

router.use(requireRole('admin'));

router.get('/', c.dashboard);

// locatii
router.get('/locations', c.locations);
router.get('/locations/new', c.locationNew);
router.post('/locations', upload.array('images', 6), c.locationCreate);
router.get('/locations/:id', c.locationManage);
router.get('/locations/:id/edit', c.locationEdit);
router.post('/locations/:id', upload.array('images', 6), c.locationUpdate);
router.post('/locations/:id/toggle', c.toggleBlock);

// manage: pricing + blocked + documente locatie
router.get('/locations/:id/manage', c.locationManage);
router.post('/locations/:id/pricing', c.addPricingRule);
router.post('/locations/:id/pricing/:ruleId/delete', c.deletePricingRule);
router.post('/locations/:id/blocked', c.addBlockedDate);
router.post('/locations/:id/blocked/:blockId/delete', c.deleteBlockedDate);
router.get('/locations/:id/offer', c.generateOffer);
router.get('/locations/:id/poster', c.generatePoster);

// rezervari
router.get('/reservations', c.reservations);
router.post('/reservations/:id/confirm', c.confirmReservation);
router.post('/reservations/:id/reject', c.rejectReservation);
router.get('/reservations/:id/invoice', c.generateInvoice);
router.get('/reservations/:id/contract', c.generateContract);

// raport + profil
router.get('/report', c.report);
router.get('/profile', c.profile);
router.post('/profile', c.profileUpdate);

module.exports = router;
