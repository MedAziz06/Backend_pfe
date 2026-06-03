const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const inscriptionController = require('../controllers/inscriptionController');
const { protect, authorizeRoles } = require('../middlewares/authMiddleware');

// Toutes les routes admin nécessitent d'être connecté ET d'avoir le rôle Admin
const isAdmin = [protect, authorizeRoles('Admin')];

// GET  /api/admin/teachers/pending   → Liste les enseignants en attente
router.get('/teachers/pending', isAdmin, adminController.getPendingTeachers);

// PATCH  /api/admin/teachers/:id/status → Met à jour le statut d'un enseignant (approved/rejected)
router.patch('/teachers/:id/status', isAdmin, adminController.updateTeacherStatus);

// GET /api/admin/overview-stats?month=0..11 → Statistiques globales du tableau de bord
router.get('/overview-stats', isAdmin, adminController.getOverviewStats);

// ===============================================
// ROUTES COURS
// ===============================================
// IMPORTANT: la route 'pending' doit être AVANT la route '/:id'
router.get('/courses/pending', isAdmin, adminController.getPendingCoursesWithDetails);
router.post('/courses/:id/remarque', isAdmin, adminController.addCourseRemarque);

router.get('/courses', isAdmin, adminController.getCourses);
router.patch('/courses/:id/status', isAdmin, adminController.updateCourseStatus);
router.post('/courses', isAdmin, adminController.createCourse);
router.put('/courses/:id', isAdmin, adminController.updateCourse);
router.delete('/courses/:id', isAdmin, adminController.deleteCourse);

// ===============================================
// ROUTES ETUDIANTS
// ===============================================
router.get('/students/stats', isAdmin, adminController.getStudentStats);
router.get('/students', isAdmin, adminController.getStudents);
router.post('/students', isAdmin, adminController.createStudent);
router.put('/students/:id', isAdmin, adminController.updateStudent);
router.delete('/students/:id', isAdmin, adminController.deleteStudent);

// ===============================================
// ROUTES INSCRIPTIONS (admin)
// ===============================================
// GET /api/admin/inscriptions → toutes les inscriptions
router.get('/inscriptions', isAdmin, inscriptionController.getAllInscriptions);

module.exports = router;
