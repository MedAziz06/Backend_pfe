const Message = require("../models/Message");
const Inscription = require("../models/Inscription");
const Course = require("../models/Course");

// Vérifie si l'utilisateur a accès au chat du cours (inscrit OU enseignant du cours)
const checkCourseAccess = async (userId, courseId) => {
  const inscription = await Inscription.findOne({
    etudiant_id: userId,
    cours_id: courseId,
  });
  if (inscription) return true;

  // Vérifier si c'est l'enseignant du cours
  const course = await Course.findById(courseId).select("enseignant_id");
  if (course && String(course.enseignant_id) === String(userId)) return true;

  return false;
};

// GET /api/chat/:courseId/messages?page=1&limit=50
const getMessages = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { page = 1, limit = 50 } = req.query;
    const userId = req.user._id;

    const hasAccess = await checkCourseAccess(userId, courseId);
    if (!hasAccess) {
      return res
        .status(403)
        .json({ message: "Accès refusé : vous n'êtes pas inscrit à ce cours." });
    }

    const messages = await Message.find({ courseId, deleted: { $ne: true } })
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit))
      .populate("sender", "nom_complet image role")
      .lean();

    // Normaliser le champ name pour le frontend
    messages.forEach((m) => {
      if (m.sender) {
        m.sender.name = m.sender.nom_complet || "Utilisateur";
        m.sender.avatar = m.sender.image || null;
      }
    });

    res.json(messages.reverse());
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

const getMyChatCourses = async (req, res) => {
  try {
    const userId = req.user._id;

    // Récupérer les cours où l'utilisateur est inscrit
    const inscriptions = await Inscription.find({ etudiant_id: userId }).select("cours_id");
    const inscribedCourseIds = inscriptions.map(i => i.cours_id);

    // Récupérer les cours où l'utilisateur est enseignant
    const taughtCourses = await Course.find({ enseignant_id: userId }).select("_id");
    const taughtCourseIds = taughtCourses.map(c => c._id);

    // Fusionner les IDs et récupérer les détails des cours
    const allCourseIds = [...new Set([...inscribedCourseIds.map(String), ...taughtCourseIds.map(String)])];
    const courses = await Course.find({ _id: { $in: allCourseIds } })
      .select("titre description imageCours participants niveau categorie enseignant_id")
      .lean();

    res.json(courses);
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

module.exports = { getMessages, checkCourseAccess, getMyChatCourses };