const express = require('express');
const router = express.Router();
const aiController = require('../controllers/aiController');
const { protect, authorizeRoles } = require('../middlewares/authMiddleware');

// Seul un étudiant peut recevoir des recommandations et un rapport personnel
router.get('/recommendations', protect, authorizeRoles('Étudiant'), aiController.getRecommendations);
router.get('/report', protect, authorizeRoles('Étudiant'), aiController.generateProgressReport);

module.exports = router;