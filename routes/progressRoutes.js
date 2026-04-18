const express = require('express');
const router = express.Router();
const progressController = require('../controllers/progressController');
const { protect } = require('../middlewares/authMiddleware');

// PATCH /api/progress/update-progress — Sauvegarde atomique ($inc + $addToSet + arrayFilters)
router.patch('/update-progress', protect, progressController.updateProgress);

// PATCH /api/progress/update — Alias rétro-compatible
router.patch('/update', protect, progressController.updateProgress);

// PATCH /api/progress/update-lesson — Heartbeat : % de lecture + additionalTime
router.patch('/update-lesson', protect, progressController.updateLessonProgress);

// GET /api/progress/dashboard — Tableau de bord de progression de l'étudiant connecté
router.get('/dashboard', protect, progressController.getProgressDashboard);

module.exports = router;

