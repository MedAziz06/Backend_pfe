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

module.exports = router;

