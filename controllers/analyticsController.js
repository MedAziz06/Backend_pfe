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

// Dashboard complet enseignant (timeline, activité, complétion par cours)
exports.getTeacherDashboard = async (req, res) => {
  try {
    const teacherId = req.user?._id || req.user?.id;
    if (!teacherId) {
      return res.status(401).json({ message: 'Utilisateur non authentifié' });
    }

    const Progression = require('../models/Progression');
    const Lesson = require('../models/Lesson');

    const courses = await Course.find({ enseignant_id: teacherId })
      .select('_id titre status participants prix rating avis')
      .lean();
    const courseIds = courses.map(c => c._id);

    // All progressions for teacher's courses
    const allProgs = await Progression.find({ cours_id: { $in: courseIds } })
      .populate('etudiant_id', 'nom_complet')
      .populate('cours_id', 'titre')
      .lean();

    // 1. Weekly enrollment timeline (last 8 weeks)
    const now = new Date();
    const weeklyEnrollments = [];
    for (let i = 7; i >= 0; i--) {
      const weekStart = new Date(now);
      weekStart.setDate(weekStart.getDate() - (i + 1) * 7);
      const weekEnd = new Date(now);
      weekEnd.setDate(weekEnd.getDate() - i * 7);

      const count = allProgs.filter(p => {
        const d = new Date(p.dateInscription || p.createdAt);
        return d >= weekStart && d < weekEnd;
      }).length;

      weeklyEnrollments.push({ week: `S${8 - i}`, count });
    }

    // 2. Recent activity
    const sortedProgs = [...allProgs]
      .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
      .slice(0, 10);

    const activity = sortedProgs.map(p => {
      const name = p.etudiant_id?.nom_complet || 'Étudiant';
      const course = p.cours_id?.titre || 'Cours';

      if (p.progression >= 100) {
        return { dot: '#0D9373', msg: `${name} a terminé ${course} ✅`, time: p.updatedAt };
      }
      if (!p.progression) {
        return { dot: '#3b82f6', msg: `${name} s'est inscrit à ${course}`, time: p.dateInscription || p.createdAt };
      }
      return { dot: '#f59e0b', msg: `${name} progresse dans ${course} (${p.progression}%)`, time: p.updatedAt };
    });

    // 3. Completion by course
    const completionByCourse = courses.map(c => {
      const courseProgs = allProgs.filter(p => {
        const pCourseId = p.cours_id?._id?.toString() || p.cours_id?.toString();
        return pCourseId === c._id.toString();
      });
      const avgCompletion = courseProgs.length > 0
        ? Math.round(courseProgs.reduce((s, p) => s + (p.progression || 0), 0) / courseProgs.length)
        : 0;
      return { courseId: c._id, courseTitle: c.titre, avgCompletion, studentCount: courseProgs.length };
    });

    // 4. Completion timeline per course (8 weeks)
    const completionTimeline = {};
    for (const course of courses) {
      const courseProgs = allProgs.filter(p => {
        const pCourseId = p.cours_id?._id?.toString() || p.cours_id?.toString();
        return pCourseId === course._id.toString();
      });

      const timeline = [];
      for (let i = 7; i >= 0; i--) {
        const weekEnd = new Date(now);
        weekEnd.setDate(weekEnd.getDate() - i * 7);

        // Students enrolled by this week
        const enrolledByWeek = courseProgs.filter(p => {
          const enrolled = new Date(p.dateInscription || p.createdAt);
          return enrolled <= weekEnd;
        });

        if (enrolledByWeek.length === 0) {
          timeline.push({ week: `S${8 - i}`, avg: 0, students: 0 });
        } else {
          // Estimate: students enrolled earlier have higher completion (linear interpolation)
          const avg = Math.round(
            enrolledByWeek.reduce((sum, p) => {
              const enrolled = new Date(p.dateInscription || p.createdAt);
              const totalDays = Math.max((now - enrolled) / 86400000, 1);
              const daysSinceWeekEnd = Math.max((now - weekEnd) / 86400000, 0);
              const ratio = totalDays > 0 ? Math.max(1 - daysSinceWeekEnd / totalDays, 0) : 1;
              return sum + Math.round((p.progression || 0) * ratio);
            }, 0) / enrolledByWeek.length
          );
          timeline.push({ week: `S${8 - i}`, avg: Math.min(avg, 100), students: enrolledByWeek.length });
        }
      }

      completionTimeline[course._id.toString()] = {
        courseTitle: course.titre,
        timeline
      };
    }

    // 5. Global stats
    const uniqueStudents = new Set(
      allProgs.map(p => (p.etudiant_id?._id || p.etudiant_id)?.toString())
    ).size;
    const allCompletions = allProgs.map(p => p.progression || 0);
    const avgCompletion = allCompletions.length > 0
      ? Math.round(allCompletions.reduce((a, b) => a + b, 0) / allCompletions.length) : 0;

    const totalRevenue = courses.reduce((sum, c) => sum + (c.prix || 0) * (c.participants?.length || 0), 0);

    const coursesWithRating = courses.filter(c => c.rating > 0);
    const avgRating = coursesWithRating.length > 0
      ? Number((coursesWithRating.reduce((s, c) => s + c.rating, 0) / coursesWithRating.length).toFixed(1))
      : null;

    return res.json({
      weeklyEnrollments,
      activity,
      completionByCourse,
      completionTimeline,
      stats: { totalStudents: uniqueStudents, totalRevenue, avgRating, avgCompletion }
    });

  } catch (error) {
    console.error('Erreur getTeacherDashboard:', error);
    return res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
};
