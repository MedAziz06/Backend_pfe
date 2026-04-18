const Course = require('../models/Course');

/**
 * GET /api/analytics/teacher-stats
 * Stats pour l'enseignant connecté.
 *
 * NOTE:
 * - Le schéma Enrollment actuel ne contient pas de "prix" ni "status" de paiement,
 *   donc totalRevenue reste à 0 (placeholder).
 * - Aucun modèle/field "rating" n'existe dans ce backend, donc avgRating reste null (placeholder).
 */
exports.getTeacherStats = async (req, res) => {
  try {
    const teacherId = req.user?._id || req.user?.id;
    if (!teacherId) {
      return res.status(401).json({ message: 'Utilisateur non authentifié' });
    }

    const perCourse = await Course.aggregate([
      { $match: { enseignant_id: teacherId } },
      {
        $addFields: {
          uniqueStudents: "$participants"
        },
      },
      {
        $project: {
          _id: 1,
          titre: 1,
          status: 1,
          prix: 1,
          studentCount: { $size: { $ifNull: ['$uniqueStudents', []] } },
          avgRating: {
            $round: [{ $ifNull: [{ $avg: '$avis.note' }, null] }, 1]
          },
        },
      },
      {
        $addFields: {
          courseRevenue: { $multiply: [{ $ifNull: ['$prix', 0] }, '$studentCount'] }
        }
      },
      { $sort: { studentCount: -1, createdAt: -1 } },
    ]);

    const totalStudents = perCourse.reduce((acc, c) => acc + (c.studentCount || 0), 0);
    const totalRevenue = perCourse.reduce((acc, c) => acc + (c.courseRevenue || 0), 0);
    
    // Average rating globally for the teacher
    const coursesWithRating = perCourse.filter(c => c.avgRating != null);
    const globalAvgRating = coursesWithRating.length > 0 
      ? Number((coursesWithRating.reduce((acc, c) => acc + c.avgRating, 0) / coursesWithRating.length).toFixed(1))
      : null;

    return res.json({
      totalStudents,
      totalRevenue,
      avgRating: globalAvgRating,
      courses: perCourse,
      mostPopularCourse: perCourse[0] || null,
    });
  } catch (error) {
    console.error('Erreur getTeacherStats:', error);
    return res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
};

