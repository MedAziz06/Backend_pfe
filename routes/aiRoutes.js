const express = require('express');
const router = express.Router();
const aiController = require('../controllers/aiController');
const { protect, authorizeRoles } = require('../middlewares/authMiddleware');
const upload = require('../middlewares/uploadMiddleware'); // Import de multer

// --- Recommandations et Rapports ---
router.get('/recommendations', protect, authorizeRoles('Étudiant'), aiController.getRecommendations);
router.get('/report', protect, authorizeRoles('Étudiant'), aiController.generateProgressReport);

// --- Analyse du Tajwid (Nouveau) ---
// On utilise .single('audio') car le frontend enverra le fichier sous la clé "audio"
router.post(
    '/analyze-tajweed', 
    protect, 
    authorizeRoles('Étudiant'), 
    upload.single('audio'), 
    aiController.analyzeTajweed
);

module.exports = router;