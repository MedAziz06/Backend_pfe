const express = require('express');
const router = express.Router();
const inscriptionController = require('../controllers/inscriptionController');
const { protect, authorizeRoles } = require('../middlewares/authMiddleware');

// POST /api/inscriptions — Inscrire un étudiant à un cours
router.post(
    '/',
    protect,
    authorizeRoles('Étudiant'),
    inscriptionController.inscrire
);

// GET /api/inscriptions/me — Tous les cours de l'étudiant connecté
router.get(
    '/me',
    protect,
    authorizeRoles('Étudiant'),
    inscriptionController.getMesInscriptions
);

// GET /api/inscriptions/:id — Détail d'une inscription
router.get(
    '/:id',
    protect,
    inscriptionController.getInscription
);

// DELETE /api/inscriptions/:id — Désinscrire
router.delete(
    '/:id',
    protect,
    inscriptionController.desinscrire
);

module.exports = router;
