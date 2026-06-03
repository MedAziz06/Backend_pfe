const { User } = require('../models/User');
const { sendTeacherStatusEmail, sendCourseStatusEmail } = require('../services/emailService');
const Inscription = require('../models/Inscription');
const Lesson = require('../models/Lesson');
const Quiz = require('../models/Quiz');

// --- GET /api/admin/teachers/pending ---
// Récupère tous les enseignants dont le statut est 'pending'
exports.getPendingTeachers = async (req, res) => {
  try {
    const teachers = await User.find({ role: 'Enseignant', status: 'pending' })
      .select('-mot_de_passe')
      .sort({ createdAt: -1 }); // Les plus récents en premier

    return res.status(200).json({ teachers });
  } catch (error) {
    console.error('Erreur getPendingTeachers:', error);
    return res.status(500).json({ message: error.message });
  }
};

// --- PATCH /api/admin/teachers/:id/status ---
// Met à jour le statut d'un enseignant (approved, rejected)
exports.updateTeacherStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: "Statut invalide" });
    }

    const teacher = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'Enseignant' },
      { status },
      { new: true }
    ).select('-mot_de_passe');

    if (!teacher) {
      return res.status(404).json({ message: 'Enseignant introuvable.' });
    }

    // Envoi de l'e-mail de notification
    try {
      await sendTeacherStatusEmail(teacher.email, status, teacher.nom_complet);
    } catch (emailError) {
      console.error("Erreur lors de l'envoi de l'e-mail de statut :", emailError);
      // On continue même si l'e-mail échoue, car le statut a bien été mis à jour
    }

    return res.status(200).json({
      message: `Le compte de ${teacher.nom_complet} a été mis à jour avec le statut : ${status}.`,
      teacher,
    });
  } catch (error) {
    console.error('Erreur updateTeacherStatus:', error);
    return res.status(500).json({ message: error.message });
  }
};

// ===============================================
// STATISTIQUES TABLEAU DE BORD
// ===============================================
const Course = require('../models/Course');

/**
 * GET /api/admin/overview-stats?month=0..11
 * month : index du mois (0=Jan … 11=Déc). Si absent → stats globales.
 */
exports.getOverviewStats = async (req, res) => {
  try {
    const year  = new Date().getFullYear();
    const month = req.query.month !== undefined ? parseInt(req.query.month, 10) : null;

    // Fenêtre temporelle
    let dateFilter = {};
    if (month !== null && !isNaN(month)) {
      const start = new Date(year, month, 1);
      const end   = new Date(year, month + 1, 1);
      dateFilter  = { $gte: start, $lt: end };
    }

    // 1. Nombre d'étudiants inscrits sur la plateforme (par createdAt)
    const studentQuery = { role: 'Étudiant' };
    if (month !== null) studentQuery.createdAt = dateFilter;
    const totalStudents = await User.countDocuments(studentQuery);

    // 2. Nombre d'enseignants approuvés (par createdAt)
    const teacherQuery = { role: 'Enseignant', status: 'approved' };
    if (month !== null) teacherQuery.createdAt = dateFilter;
    const totalTeachers = await User.countDocuments(teacherQuery);

    // 3. Nombre de cours publiés (status 'publié', par dateCreation)
    const courseQuery = { status: { $in: ['publié', 'approved'] } };
    if (month !== null) courseQuery.dateCreation = dateFilter;
    const totalCourses = await Course.countDocuments(courseQuery);

    // 4. Revenus totaux (inscriptions × prix du cours, filtré par inscritLe)
    const inscriptionMatch = {};
    if (month !== null) inscriptionMatch.inscritLe = dateFilter;

    const revenueAgg = await Inscription.aggregate([
      { $match: inscriptionMatch },
      {
        $lookup: {
          from: 'courses',
          localField: 'cours_id',
          foreignField: '_id',
          as: 'course',
        },
      },
      { $unwind: '$course' },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: { $ifNull: ['$course.prix', 0] } },
          totalInscriptions: { $sum: 1 },
        },
      },
    ]);

    const totalRevenue      = revenueAgg[0]?.totalRevenue      || 0;
    const totalInscriptions = revenueAgg[0]?.totalInscriptions || 0;

    return res.status(200).json({
      totalStudents,
      totalTeachers,
      totalCourses,
      totalRevenue,
      totalInscriptions,
    });
  } catch (error) {
    console.error('Erreur getOverviewStats:', error);
    return res.status(500).json({ message: error.message });
  }
};

// ===============================================
// COURS (CRUD)
// ===============================================

exports.getCourses = async (req, res) => {
  try {
    const courses = await Course.find()
      .populate('enseignant_id', 'nom_complet')
      .sort({ createdAt: -1 });

    // Formatage pour accommoder votre composant (qui attend 'prof' au lieu de 'enseignant_id')
    const formattedCourses = courses.map(course => {
      const obj = course.toObject();
      obj.prof = course.enseignant_id ? course.enseignant_id.nom_complet : 'Non assigné';
      obj.isPublished = obj.status === 'publié' || obj.status === 'approved';
      return obj;
    });

    return res.status(200).json({ courses: formattedCourses });
  } catch (error) {
    console.error('Erreur getCourses:', error);
    return res.status(500).json({ message: error.message });
  }
};

exports.updateCourseStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!['brouillon', 'publié', 'pending', 'approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: "Statut invalide" });
    }

    const updated = await Course.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    ).populate('enseignant_id', 'nom_complet email remarques');

    if (!updated) {
      return res.status(404).json({ message: 'Cours introuvable.' });
    }

    // Envoi email à l'enseignant si cours approuvé ou refusé
    if (['approved', 'rejected'].includes(status) && updated.enseignant_id?.email) {
      try {
        await sendCourseStatusEmail(
          updated.enseignant_id.email,
          status,
          updated.enseignant_id.nom_complet || 'Enseignant',
          updated.titre,
          updated.remarques || []
        );
      } catch (emailErr) {
        console.error('Erreur envoi email statut cours:', emailErr);
      }
    }

    const obj = updated.toObject();
    obj.prof = updated.enseignant_id ? updated.enseignant_id.nom_complet : 'Non assigné';
    obj.isPublished = obj.status === 'publié' || obj.status === 'approved';

    return res.status(200).json({
      message: `Statut du cours mis à jour avec le statut : ${status}.`,
      course: obj,
    });
  } catch (error) {
    console.error('Erreur updateCourseStatus:', error);
    return res.status(500).json({ message: error.message });
  }
};

// ===============================================
// COURS EN ATTENTE — Détails complets
// ===============================================

/**
 * GET /api/admin/courses/pending
 * Retourne les cours en statut 'pending' avec leurs leçons et quiz associés
 */
exports.getPendingCoursesWithDetails = async (req, res) => {
  try {
    const pendingCourses = await Course.find({ status: 'pending' })
      .populate('enseignant_id', 'nom_complet email')
      .sort({ createdAt: -1 })
      .lean();

    const coursesWithDetails = await Promise.all(
      pendingCourses.map(async (course) => {
        const lessons = await Lesson.find({ cours_id: course._id }).sort({ ordre: 1 }).lean();
        const lessonIds = lessons.map(l => l._id);
        const quizzes = await Quiz.find({ lecon_id: { $in: lessonIds } }).lean();
        const quizByLessonId = new Map(quizzes.map(q => [String(q.lecon_id), q]));

        const lessonsSummary = lessons.map(l => ({
          _id: l._id,
          titre: l.titre,
          ordre: l.ordre,
          typeContenu: l.typeContenu,
          hasQuiz: quizByLessonId.has(String(l._id)),
          quizTitre: quizByLessonId.get(String(l._id))?.titre || null,
          nbQuestions: quizByLessonId.get(String(l._id))?.questions?.length || 0,
        }));

        return {
          ...course,
          enseignant: course.enseignant_id ? course.enseignant_id.nom_complet : 'Non assigné',
          enseignantEmail: course.enseignant_id?.email || null,
          lecons: lessonsSummary,
        };
      })
    );

    return res.status(200).json({ courses: coursesWithDetails });
  } catch (error) {
    console.error('Erreur getPendingCoursesWithDetails:', error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * POST /api/admin/courses/:id/remarque
 * Ajoute une remarque de l'admin à un cours
 */
exports.addCourseRemarque = async (req, res) => {
  try {
    const { texte } = req.body;
    if (!texte?.trim()) {
      return res.status(400).json({ message: 'Le texte de la remarque est requis.' });
    }

    const course = await Course.findById(req.params.id).populate('enseignant_id', 'nom_complet email');
    if (!course) {
      return res.status(404).json({ message: 'Cours introuvable.' });
    }

    const newRemarque = { texte: texte.trim(), date: new Date(), lu: false };
    course.remarques.push(newRemarque);
    await course.save();

    return res.status(201).json({
      message: 'Remarque ajoutée avec succès.',
      remarque: newRemarque,
      remarques: course.remarques,
    });
  } catch (error) {
    console.error('Erreur addCourseRemarque:', error);
    return res.status(500).json({ message: error.message });
  }
};

exports.createCourse = async (req, res) => {
  try {
    const { titre, prof } = req.body;
    
    // Création minimaliste avec des valeurs par défaut pour les champs requis
    const newCourse = new Course({
      titre,
      description: 'Nouvelle description',
      niveau: 'Débutant',
      categorie: 'Générale',
      // On associe l'admin ou on cherche l'enseignant si présent, ici on utilise l'admin connecté pour éviter l'erreur mongoose.
      // Idéalement il faudrait rechercher l'enseignant par son nom "prof"
      enseignant_id: req.user._id,
      status: 'brouillon'
    });

    await newCourse.save();
    return res.status(201).json({ course: newCourse });
  } catch (error) {
    console.error('Erreur createCourse:', error);
    return res.status(500).json({ message: error.message });
  }
};

exports.updateCourse = async (req, res) => {
  try {
    const { titre, prof } = req.body;
    const updated = await Course.findByIdAndUpdate(
      req.params.id,
      { titre },
      { new: true }
    );
    return res.status(200).json({ course: updated });
  } catch (error) {
    console.error('Erreur updateCourse:', error);
    return res.status(500).json({ message: error.message });
  }
};

exports.deleteCourse = async (req, res) => {
  try {
    await Course.findByIdAndDelete(req.params.id);
    return res.status(200).json({ message: 'Cours supprimé' });
  } catch (error) {
    console.error('Erreur deleteCourse:', error);
    return res.status(500).json({ message: error.message });
  }
};

// ===============================================
// ETUDIANTS (CRUD)
// ===============================================

exports.getStudents = async (req, res) => {
  try {
    const Progression = require('../models/Progression');
    const Lesson = require('../models/Lesson');
    const students = await User.find({ role: 'Étudiant' })
      .select('-mot_de_passe')
      .sort({ createdAt: -1 });

    const totalLessons = await Lesson.countDocuments();

    // Ajout formatage et stats pour le front
    const formattedStudents = await Promise.all(students.map(async (s) => {
      const obj = s.toObject();
      obj.nom = obj.nom_complet;
      obj.isActive = obj.status === 'approved';
      
      // Calculate stats per student
      const progressions = await Progression.find({ etudiant_id: s._id });
      
      obj.totalCoursInscrits = progressions.length;
      obj.totalLeconsCompletees = progressions.reduce((sum, p) => sum + (p.completedLessons?.length || 0), 0);
      obj.totalTimeSpent = progressions.reduce((sum, p) => sum + (p.totalTimeSpent || 0), 0);
      obj.totalLecons = totalLessons; // Total lessons available, or you could do it per enrolled course, but total in platform is fine for now, or total in their courses. Let's do total in their courses.
      
      // Total lessons in their enrolled courses
      const enrolledCourseIds = progressions.map(p => p.cours_id);
      const lessonsInEnrolledCourses = await Lesson.countDocuments({ cours_id: { $in: enrolledCourseIds } });
      obj.totalLecons = lessonsInEnrolledCourses;
      
      obj.inscrit = obj.createdAt ? new Date(obj.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Date inconnue';

      return obj;
    }));

    return res.status(200).json({ students: formattedStudents });
  } catch (error) {
    console.error('Erreur getStudents:', error);
    return res.status(500).json({ message: error.message });
  }
};

exports.createStudent = async (req, res) => {
  try {
    const { nom, email } = req.body;
    
    const newStudent = new User({
      nom_complet: nom || 'Étudiant',
      email,
      mot_de_passe: '123456', // mot de passe par défaut
      role: 'Étudiant',
      status: 'approved'
    });

    // on peut initialiser un enrollment vide plus tard si on veut
    await newStudent.save();
    return res.status(201).json({ student: newStudent });
  } catch (error) {
    console.error('Erreur createStudent:', error);
    return res.status(500).json({ message: error.message });
  }
};

exports.updateStudent = async (req, res) => {
  try {
    const { nom, email } = req.body;
    const updateData = {};
    if (nom) updateData.nom_complet = nom;
    if (email) updateData.email = email;

    const updated = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'Étudiant' },
      updateData,
      { new: true }
    );
    return res.status(200).json({ student: updated });
  } catch (error) {
    console.error('Erreur updateStudent:', error);
    return res.status(500).json({ message: error.message });
  }
};

exports.deleteStudent = async (req, res) => {
  try {
    await User.findOneAndDelete({ _id: req.params.id, role: 'Étudiant' });
    return res.status(200).json({ message: 'Étudiant supprimé' });
  } catch (error) {
    console.error('Erreur deleteStudent:', error);
    return res.status(500).json({ message: error.message });
  }
};

// ===============================================
// STATISTIQUES GLOBALES DES ÉTUDIANTS
// ===============================================
exports.getStudentStats = async (req, res) => {
  try {
    const Progression = require('../models/Progression');
    const Lesson = require('../models/Lesson');

    // Total inscriptions (cours inscrits)
    const totalEnrolled = await Progression.countDocuments();

    // Total leçons complétées (somme de completedLessons sur toutes les progressions)
    const completedAgg = await Progression.aggregate([
      { $project: { count: { $size: { $ifNull: ['$completedLessons', []] } } } },
      { $group: { _id: null, total: { $sum: '$count' } } }
    ]);
    const totalCompletedLessons = completedAgg[0]?.total || 0;

    // Total leçons dans la plateforme
    const totalLessons = await Lesson.countDocuments();

    // Temps total passé (en secondes)
    const timeAgg = await Progression.aggregate([
      { $group: { _id: null, total: { $sum: '$totalTimeSpent' } } }
    ]);
    const totalTimeSpent = timeAgg[0]?.total || 0;

    return res.status(200).json({
      totalEnrolled,
      totalCompletedLessons,
      totalLessons,
      totalTimeSpent,
    });
  } catch (error) {
    console.error('Erreur getStudentStats:', error);
    return res.status(500).json({ message: error.message });
  }
};
