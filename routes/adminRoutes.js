const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { protect, authorizeRoles } = require('../middlewares/authMiddleware');

// Toutes les routes admin nécessitent d'être connecté ET d'avoir le rôle Admin
const isAdmin = [protect, authorizeRoles('Admin')];

// GET  /api/admin/teachers/pending   → Liste les enseignants en attente
router.get('/teachers/pending', isAdmin, adminController.getPendingTeachers);

// PUT  /api/admin/teachers/:id/approve → Approuve l'enseignant
router.put('/teachers/:id/approve', isAdmin, adminController.approveTeacher);

// PUT  /api/admin/teachers/:id/reject  → Refuse l'enseignant
router.put('/teachers/:id/reject', isAdmin, adminController.rejectTeacher);

// ===============================================
// ROUTES COURS
// ===============================================
router.get('/courses', isAdmin, adminController.getCourses);
router.post('/courses', isAdmin, adminController.createCourse);
router.put('/courses/:id', isAdmin, adminController.updateCourse);
router.delete('/courses/:id', isAdmin, adminController.deleteCourse);

// ===============================================
// ROUTES ETUDIANTS
// ===============================================
router.get('/students', isAdmin, adminController.getStudents);
router.post('/students', isAdmin, adminController.createStudent);
router.put('/students/:id', isAdmin, adminController.updateStudent);
router.delete('/students/:id', isAdmin, adminController.deleteStudent);

module.exports = router;
