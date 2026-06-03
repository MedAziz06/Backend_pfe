const express = require('express');
const router  = express.Router();
const aiController = require('../controllers/aiController');
const { protect, authorizeRoles } = require('../middlewares/authMiddleware');
const upload = require('../middlewares/uploadMiddleware');

// --- Recommandations et Rapports ---
router.get('/recommendations', protect, authorizeRoles('Étudiant'), aiController.getRecommendations);
router.get('/report',          protect, authorizeRoles('Étudiant'), aiController.generateProgressReport);

// --- Analyse du Tajwid ---
router.post(
  '/analyze-tajweed',
  protect,
  authorizeRoles('Étudiant'),
  upload.single('audio'),
  aiController.analyzeTajweed
);

// --- Flashcards ---
router.post(
  '/flashcards/generate/:lessonId',
  protect,
  authorizeRoles('Enseignant'),
  aiController.generateFlashcards
);
router.put(
  '/flashcards/update/:lessonId',
  protect,
  authorizeRoles('Enseignant'),
  aiController.updateFlashcards
);
router.get(
  '/flashcards/:lessonId',
  protect,
  aiController.getFlashcards
);

module.exports = router;