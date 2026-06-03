const express = require('express');
const router = express.Router();

const { protect, authorizeRoles } = require('../middlewares/authMiddleware');
const analyticsController = require('../controllers/analyticsController');

// Stats enseignant
router.get(
  '/teacher-stats',
  protect,
  authorizeRoles('Enseignant'),
  analyticsController.getTeacherStats,
);

// Dashboard complet enseignant
router.get(
  '/teacher-dashboard',
  protect,
  authorizeRoles('Enseignant'),
  analyticsController.getTeacherDashboard,
);

module.exports = router;
