const express = require('express');
const router = express.Router();
const enrollmentController = require('../controllers/enrollmentController');
const { protect, authorizeRoles } = require('../middlewares/authMiddleware');

// Seuls les étudiants peuvent s'inscrire et mettre à jour leur progression
router.post('/enroll', protect, authorizeRoles('Étudiant'), enrollmentController.enrollInCourse);
router.put('/progress', protect, authorizeRoles('Étudiant'), enrollmentController.updateProgression);

// Suivi par vidéo
router.post('/video-vue', protect, authorizeRoles('Étudiant'), enrollmentController.markVideoWatched);
router.get('/lesson-progress/:lessonId', protect, authorizeRoles('Étudiant'), enrollmentController.getLessonProgress);
router.post('/save-quiz-result', protect, authorizeRoles('Étudiant'), enrollmentController.saveQuizResult);

// Suivi d'un cours entier
router.get('/course/:courseId', protect, authorizeRoles('Étudiant'), enrollmentController.getCourseEnrollment);

module.exports = router;