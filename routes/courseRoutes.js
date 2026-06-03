const express = require('express');
const router = express.Router();

// Importation des contrôleurs
const {
  createCourse,
  updateCourse,
  deleteCourse,
  getAllCourses,
  getMyCourses,
  getCourseById,
  getPublicCourseById,
  enrollInCourse,
  createFullCourse,
  updateFullCourse,
  addReview,
  getCourseRemarques,
  getMyStudents,
} = require('../controllers/courseController');
const lessonController = require('../controllers/lessonController');

// Importation des middlewares
const { protect, authorizeRoles } = require('../middlewares/authMiddleware');
const upload = require('../middlewares/uploadMiddleware'); // Instance Multer

// ==========================================
// ROUTES POUR LES COURS (CRUD)
// ==========================================
// Appliquer les middlewares protect et authorizeRoles à toutes ces routes
router.post('/', protect, authorizeRoles('Enseignant'), createCourse);
router.delete('/:id', protect, authorizeRoles('Enseignant'), deleteCourse);
// Catalogue (réservé aux étudiants)
router.get('/', protect, authorizeRoles('Etudiant'), getAllCourses);

// Détails d'un cours pour la page "Course Details"
// (sans protect si la page est publique)
router.get('/public/:id', getPublicCourseById);

// Inscription à un cours (alias pratique)
router.post(
  '/:id/enroll',
  protect,
  authorizeRoles('Étudiant'),
  enrollInCourse,
);

// Ajouter un avis à un cours
router.post(
  '/:id/review',
  protect,
  authorizeRoles('Étudiant'),
  addReview,
);

// Consultation d'une leçon (étudiant inscrit ou enseignant propriétaire)
router.get(
  '/:courseId/lessons',
  lessonController.getLessonsByCourse
);

// Consultation d'une seule leçon détaillée
router.get(
  '/:courseId/lessons/:lessonId',
  protect,
  async (req, res, next) => {
    try {
      const { getLessonForStudent } = require('../controllers/courseController');
      return getLessonForStudent(req, res, next);
    } catch (error) {
      next(error);
    }
  }
);

// Cours de l'enseignant connecté
router.get('/my-courses', protect, authorizeRoles('Enseignant'), getMyCourses);

// Étudiants inscrits aux cours de l'enseignant
router.get('/my-students', protect, authorizeRoles('Enseignant'), getMyStudents);

// Remarques admin sur un cours (enseignant propriétaire)
router.get('/:id/remarques', protect, authorizeRoles('Enseignant'), getCourseRemarques);

// Détails d'un cours (enseignant propriétaire)
router.get('/teacher/:id', protect, authorizeRoles('Enseignant'), getCourseById);

// Détails d'un cours (Accessible à tous, ou utilisateurs connectés)
router.get('/:id', async (req, res, next) => {
    try {
        const { getCourseById: getCourseDetails } = await import('../controllers/courseDetailsController.mjs');
        return getCourseDetails(req, res, next);
    } catch (error) {
        next(error);
    }
});

// Mise à jour d'un cours (support JSON + multipart)
router.put(
  '/:id',
  protect,
  authorizeRoles('Enseignant'),
  (req, res, next) => {
    if (req.is('multipart/form-data')) {
      return upload.any()(req, res, next);
    }
    return next();
  },
  (req, res, next) => {
    if (req.is('multipart/form-data')) {
      return updateFullCourse(req, res, next);
    }
    return updateCourse(req, res, next);
  },
);

// Création complète d'un cours avec image de couverture + médias de leçons
// Utilise upload.any() pour accepter un FormData complexe (videos_0, pdf_0, audio_0, imageCours, etc.)
router.post(
  '/full',
  protect,
  upload.any(),
  createFullCourse,
);
// ==========================================
// ROUTES POUR LES LEÇONS (Multimédia)
// ==========================================
// upload.single('media') indique à multer de chercher un fichier nommé "media" dans la requête form-data
router.post(
    '/lessons', 
    protect, 
    authorizeRoles('Enseignant'), 
    upload.single('media'), // Middleware pour intercepter le fichier (Vidéo/PDF) avant le contrôleur
    lessonController.createLesson
);

module.exports = router;