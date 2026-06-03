const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { protect, authorizeRoles } = require('../middlewares/authMiddleware');

// POST /api/payment/create-payment-intent — Créer un PaymentIntent
router.post(
    '/create-payment-intent',
    protect,
    authorizeRoles('Étudiant'),
    paymentController.createPaymentIntent
);

// POST /api/payment/confirm-and-enroll — Confirmer paiement + inscrire
router.post(
    '/confirm-and-enroll',
    protect,
    authorizeRoles('Étudiant'),
    paymentController.confirmPaymentAndEnroll
);

// GET /api/payment/history — Historique des paiements (Admin)
router.get(
    '/history',
    protect,
    authorizeRoles('Admin'),
    paymentController.getPaymentHistory
);

module.exports = router;
