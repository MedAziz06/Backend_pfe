const Course = require('../models/Course');
const Lesson = require('../models/Lesson');
const Quiz = require('../models/Quiz');
const Progression = require('../models/Progression');
const { serverAssetUrl } = require('../config/appUrls');

// Détails d'un cours pour la page publique (Catalogue / Détails)
const getPublicCourseById = async (req, res) => {
  try {
    const course = await Course.findById(req.params.id)
      .populate('enseignant_id', 'nom_complet firstName lastName image')
      .populate('avis.etudiant_id', 'nom_complet nom email')
      .lean();
    if (!course) {
      return res.status(404).json({ message: "Cours non trouvé" });
    }
    const enseignant = course.enseignant_id
      ? { 
          _id: course.enseignant_id._id,
          nom: course.enseignant_id.nom_complet || `${course.enseignant_id.firstName || ''} ${course.enseignant_id.lastName || ''}`.trim(),
          image: course.enseignant_id.image 
        }
      : null;

    return res.status(200).json({
      success: true,
      course: {
        ...course,
        enseignant,
      },
    });
  } catch (error) {
    console.error('Erreur getPublicCourseById:', error);
    return res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
};

// Détails d'un cours pour l'enseignant propriétaire (édition)
const getCourseById = async (req, res) => {
  try {
    const courseId = req.params.id;
    const mongoose = require('mongoose');
    if (!mongoose.Types.ObjectId.isValid(courseId)) {
        return res.status(400).json({ message: "ID de cours invalide ou malformé." });
    }

    const teacherId = req.user?._id || req.user?.id;
    if (!teacherId) {
      return res.status(401).json({ message: "Utilisateur non authentifié" });
    }

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: "Cours non trouvé" });
    }

    if (String(course.enseignant_id) !== String(teacherId)) {
      return res.status(403).json({ message: "Accès refusé" });
    }

    const lessons = await Lesson.find({ cours_id: course._id }).sort({ ordre: 1 });
    const lessonIds = lessons.map((l) => l._id);
    const quizzes = await Quiz.find({ lecon_id: { $in: lessonIds } });
    const quizByLessonId = new Map(quizzes.map((q) => [String(q.lecon_id), q]));

    const lecons = lessons.map((l) => {
      const quiz = quizByLessonId.get(String(l._id));
      return {
        _id: l._id,
        titre: l.titre,
        ordre: l.ordre,
        typeContenu: l.typeContenu,
        urlMedia: l.urlMedia || '',
        videos: Array.isArray(l.videos) ? l.videos : [],
        pdfPath: l.pdfPath || null,
        audioPath: l.audioPath || null,
        hasQuiz: !!quiz,
        quiz: quiz
          ? {
              _id: quiz._id,
              titre: quiz.titre,
              description: quiz.description || '',
              questions: Array.isArray(quiz.questions) ? quiz.questions : [],
            }
          : null,
      };
    });

    return res.json({ course, lecons });
  } catch (error) {
    console.error('Erreur getCourseById:', error);
    return res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
};

// Cours de l'enseignant connecté
const getMyCourses = async (req, res) => {
  try {
    const teacherId = req.user?._id || req.user?.id;
    if (!teacherId) {
      return res.status(401).json({ message: "Utilisateur non authentifié" });
    }

    const courses = await Course.aggregate([
      { $match: { enseignant_id: teacherId } },
      {
        $lookup: {
          from: 'progressions',
          localField: '_id',
          foreignField: 'cours_id',
          as: 'progressions',
        },
      },
      {
        $addFields: {
          nbEtudiants: {
            $size: { $ifNull: ['$participants', []] }
          },
          averageProgress: {
            $ifNull: [{ $avg: '$progressions.progression' }, 0],
          },
        },
      },
      {
        $project: {
          _id: 1,
          titre: 1,
          status: 1,
          remarques: 1,
          nbEtudiants: 1,
          participants: 1,
          averageProgress: { $round: ['$averageProgress', 0] },
        },
      },
      { $sort: { createdAt: -1 } },
    ]);

    return res.json(courses);
  } catch (error) {
    console.error('Erreur getMyCourses:', error);
    return res.status(500).json({
      message: "Échec de la récupération des cours de l'enseignant",
      error: error.message,
    });
  }
};

// Inscription d'un étudiant à un cours (met à jour participants + Enrollment)
const enrollInCourse = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId) {
      return res.status(401).json({ message: "Accès non autorisé" });
    }

    const courseId = req.params.id;
    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: "Cours introuvable." });
    }

    const already = Array.isArray(course.participants)
      ? course.participants.some((p) => String(p) === String(userId))
      : false;
    if (already) {
      return res.status(400).json({ message: "Vous êtes déjà inscrit à ce cours." });
    }

    await Course.updateOne(
      { _id: courseId },
      { $addToSet: { participants: userId } },
    );

    // Garder Enrollment cohérent pour progression/statistiques
    const existingEnrollment = await Progression.findOne({
      etudiant_id: userId,
      cours_id: courseId,
    });
    if (!existingEnrollment) {
      await Progression.create({
        etudiant_id: userId,
        cours_id: courseId,
        progression: 0,
      });
    }

    return res.status(200).json({ message: "Inscription réussie !" });
  } catch (error) {
    console.error('Erreur enrollInCourse:', error);
    return res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
};

const updateFullCourse = async (req, res) => {
  try {
    const teacherId = req.user?._id || req.user?.id;
    if (!teacherId) {
      return res.status(401).json({ message: "Utilisateur non authentifié" });
    }

    const course = await Course.findById(req.params.id);
    if (!course) {
      return res.status(404).json({ message: "Cours non trouvé" });
    }
    if (String(course.enseignant_id) !== String(teacherId)) {
      return res.status(403).json({ message: "Accès refusé" });
    }

    const { titre, description, niveau, categorie, status, prix, langue } = req.body;

    let objectifsData = [];
    let prerequisData = [];
    let leconsData = [];
    
    try {
      objectifsData = req.body.objectifs ? JSON.parse(req.body.objectifs) : [];
    } catch (e) {
      if (Array.isArray(req.body.objectifs)) objectifsData = req.body.objectifs;
      else if (req.body.objectifs) objectifsData = [req.body.objectifs];
    }

    try {
      prerequisData = req.body.prerequis ? JSON.parse(req.body.prerequis) : [];
    } catch (e) {
      if (Array.isArray(req.body.prerequis)) prerequisData = req.body.prerequis;
      else if (req.body.prerequis) prerequisData = [req.body.prerequis];
    }
    
    try {
      leconsData = req.body.lecons_data ? JSON.parse(req.body.lecons_data) : [];
    } catch (parseError) {
      console.error('Erreur de parsing de lecons_data (update):', parseError);
      return res.status(400).json({
        message: "Format invalide pour lecons_data (JSON attendu)",
        error: parseError.message,
      });
    }

    const allFiles = req.files || [];
    const imageFile = allFiles.find((f) => f.fieldname === 'imageCours');
    const imageCoursPath = imageFile ? imageFile.path : undefined;

    const nbLecons = leconsData.length;
    let dureeTotale = 0;
    for (const data of leconsData) {
       if (data.videosData) {
          for (const vData of data.videosData) {
             if (vData.duree && !isNaN(vData.duree)) {
                dureeTotale += Number(vData.duree);
             }
          }
       }
    }

    // Sécurité : l'enseignant ne peut pas publier directement
    const safeStatus = (status === 'publié') ? 'pending' : status;
    const updatePayload = {
      ...(titre != null ? { titre } : {}),
      ...(description != null ? { description } : {}),
      dureeTotale: dureeTotale,
      nbLecons: nbLecons,
      ...(niveau != null ? { niveau } : {}),
      ...(categorie != null ? { categorie } : {}),
      ...(langue != null ? { langue } : {}),
      ...(safeStatus != null ? { status: safeStatus } : {}),
      ...(prix != null ? { prix: Number(prix) } : {}),
      objectifs: objectifsData,
      prerequis: prerequisData,
      ...(imageCoursPath ? { imageCours: imageCoursPath } : {}),
    };

    const updatedCourse = await Course.findByIdAndUpdate(
      req.params.id,
      updatePayload,
      { returnDocument: 'after', runValidators: true },
    );

    const mongoose = require('mongoose');

    // ── STRATÉGIE UPSERT : préserver les _id des leçons existantes ──────────
    // Si le frontend renvoie un _id valide (leçon déjà en DB), on met à jour
    // la leçon EN PLACE → les flashcards conservent leur lecon_id valide.
    // Si pas d'_id (nouvelle leçon), on crée une nouvelle entrée.

    // IDs de leçons envoyés par le frontend (24-char hex = _id MongoDB existant)
    const incomingLessonIds = leconsData
      .map(d => d._id)
      .filter(id => id && typeof id === 'string' && /^[a-fA-F0-9]{24}$/.test(id));

    // Supprimer les leçons qui ont été retirées par l'enseignant
    const existingLessons = await Lesson.find({ cours_id: updatedCourse._id });
    const lessonsToDelete = existingLessons.filter(
      l => !incomingLessonIds.includes(String(l._id))
    );
    if (lessonsToDelete.length > 0) {
      const idsToDelete = lessonsToDelete.map(l => l._id);
      await Quiz.deleteMany({ lecon_id: { $in: idsToDelete } });
      await Lesson.deleteMany({ _id: { $in: idsToDelete } });
    }

    for (const [index, data] of leconsData.entries()) {
      const videosFiles = allFiles.filter((f) => f.fieldname === `videos_${index}`);
      const pdfFile = allFiles.find((f) => f.fieldname === `pdf_${index}`);
      const audioFile = allFiles.find((f) => f.fieldname === `audio_${index}`);

      const uploadedVideoPaths = videosFiles.map((f) => f.path);
      const uploadedPdfPath = pdfFile ? pdfFile.path : null;
      const uploadedAudioPath = audioFile ? audioFile.path : null;

      let fileIndex = 0;
      const finalVideos = [];
      const vDataArr = data.videosData || [];
      
      for (const vData of vDataArr) {
        if (vData.hasFile) {
           finalVideos.push({
              url: uploadedVideoPaths[fileIndex] || '',
              titre: vData.titre || '',
              duree: vData.duree && !isNaN(vData.duree) ? Number(vData.duree) : 0
           });
           fileIndex++;
        } else if (vData.url) {
           finalVideos.push({
              url: vData.url,
              titre: vData.titre || '',
              duree: vData.duree && !isNaN(vData.duree) ? Number(vData.duree) : 0
           });
        }
      }

      const existingPdfPath = data?.pdfExisting || null;
      const existingAudioPath = data?.audioExisting || null;

      const pdfPath = uploadedPdfPath || existingPdfPath;
      const audioPath = uploadedAudioPath || existingAudioPath;

      // Ignorer les leçons complètement vides (sans titre et sans contenu)
      const hasContent = finalVideos.length > 0 || pdfPath || audioPath;
      const hasTitle = data.titre && data.titre.trim();
      if (!hasTitle && !hasContent) continue;

      const lessonTitre = hasTitle ? data.titre.trim() : `Leçon ${index + 1}`;
      const urlMedia = (finalVideos.length > 0 && finalVideos[0].url) ? finalVideos[0].url : (pdfPath || audioPath || '');

      let typeContenu = 'Multiple';
      if (finalVideos.length && !pdfPath && !audioPath) typeContenu = 'Vidéo';
      else if (!finalVideos.length && pdfPath && !audioPath) typeContenu = 'PDF';
      else if (!finalVideos.length && !pdfPath && audioPath) typeContenu = 'Audio';

      const lessonPayload = {
        cours_id: updatedCourse._id,
        titre: lessonTitre,
        typeContenu,
        urlMedia,
        videos: finalVideos,
        pdfPath,
        audioPath,
        ordre: index + 1,
      };

      let savedLesson;
      const existingId = data._id && /^[a-fA-F0-9]{24}$/.test(data._id) ? data._id : null;

      if (existingId) {
        // Mise à jour EN PLACE → l'_id reste identique → flashcards préservées
        savedLesson = await Lesson.findByIdAndUpdate(
          existingId,
          lessonPayload,
          { new: true, upsert: true }
        );
      } else {
        // Nouvelle leçon → nouvel _id
        savedLesson = await Lesson.create(lessonPayload);
      }

      // Quiz : supprimer l'ancien puis recréer si nécessaire
      await Quiz.deleteMany({ lecon_id: savedLesson._id });
      if (data.hasQuiz && data.quiz) {
        await Quiz.create({
          lecon_id: savedLesson._id,
          titre: data.quiz.titre,
          description: data.quiz.description,
          questions: (data.quiz.questions || []).map((q) => ({
            texte: q.texte,
            points: q.points,
            reponses: q.reponses,
          })),
        });
      }
    }

    return res.json({
      message: "Cours mis à jour avec succès",
      courseId: updatedCourse._id,
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({ message: "Erreur de validation", errors: messages });
    }
    console.error('Erreur updateFullCourse:', error);
    return res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
};

// Création simple d'un cours (sans leçons)
const createCourse = async (req, res) => {
  try {
    const { titre, description, niveau, categorie, status, langue } = req.body;

    const course = await Course.create({
      titre,
      description,
      niveau,
      categorie,
      langue: langue || 'Français',
      status: status || 'brouillon',
      enseignant_id: req.user._id,
    });

    res.status(201).json(course);
  } catch (error) {
    console.error('Erreur createCourse:', error);
    res.status(500).json({ message: "Échec de la création du cours", error: error.message });
  }
};

// Mise à jour d'un cours existant
const updateCourse = async (req, res) => {
  try {
    const updateData = { ...req.body };
    // Sécurité : l'enseignant ne peut pas publier directement
    if (updateData.status === 'publié') {
      updateData.status = 'pending';
    }

    const course = await Course.findByIdAndUpdate(req.params.id, updateData, {
      returnDocument: 'after',
      runValidators: true,
    });

    if (!course) {
      return res.status(404).json({ message: "Cours non trouvé" });
    }

    res.json(course);
  } catch (error) {
    console.error('Erreur updateCourse:', error);
    res.status(500).json({ message: "Échec de la mise à jour du cours", error: error.message });
  }
};

// Suppression d'un cours
const deleteCourse = async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);

    if (!course) {
      return res.status(404).json({ message: "Cours non trouvé" });
    }

    const teacherId = req.user?._id || req.user?.id;
    if (!teacherId) {
      return res.status(401).json({ message: "Utilisateur non authentifié" });
    }

    if (String(course.enseignant_id) !== String(teacherId)) {
      return res.status(403).json({ message: "Accès refusé" });
    }

    await Course.findByIdAndDelete(req.params.id);
    res.json({ message: "Cours supprimé avec succès" });
  } catch (error) {
    console.error('Erreur deleteCourse:', error);
    res.status(500).json({ message: "Échec de la suppression du cours", error: error.message });
  }
};

// Liste de tous les cours publiés
const getAllCourses = async (req, res) => {
  try {
    const courses = await Course.find({ status: { $in: ['publié', 'approved'] } })
      .populate('enseignant_id', 'nom_complet nom prenom');
    res.json(courses);
  } catch (error) {
    console.error('Erreur getAllCourses:', error);
    res.status(500).json({ message: "Échec de la récupération des cours", error: error.message });
  }
};

// Création complète d'un cours avec leçons et quiz
const createFullCourse = async (req, res) => {
  try {
    // 1. On récupère les infos du cours
    const { titre, description, niveau, categorie, status, prix, langue } = req.body;

    let objectifsData = [];
    let prerequisData = [];
    let leconsData = [];

    try {
      objectifsData = req.body.objectifs ? JSON.parse(req.body.objectifs) : [];
    } catch (e) {
      if (Array.isArray(req.body.objectifs)) objectifsData = req.body.objectifs;
      else if (req.body.objectifs) objectifsData = [req.body.objectifs];
    }

    try {
      prerequisData = req.body.prerequis ? JSON.parse(req.body.prerequis) : [];
    } catch (e) {
      if (Array.isArray(req.body.prerequis)) prerequisData = req.body.prerequis;
      else if (req.body.prerequis) prerequisData = [req.body.prerequis];
    }

    // Les leçons arrivent sous forme de chaîne JSON dans FormData, on doit les parser
    try {
      leconsData = req.body.lecons_data
        ? JSON.parse(req.body.lecons_data)
        : [];
    } catch (parseError) {
      console.error('Erreur de parsing de lecons_data:', parseError);
      return res.status(400).json({
        message: "Format invalide pour lecons_data (JSON attendu)",
        error: parseError.message,
      });
    }

    // 2. Gestion de l'image de couverture du cours
    const allFiles = req.files || [];
    const imageFile = allFiles.find((f) => f.fieldname === 'imageCours');
    const imageCoursPath = imageFile ? imageFile.path : null;

    const nbLecons = leconsData.length;
    let dureeTotale = 0;
    for (const data of leconsData) {
       if (data.videosData) {
          for (const vData of data.videosData) {
             if (vData.duree && !isNaN(vData.duree)) {
                dureeTotale += Number(vData.duree);
             }
          }
       }
    }

    // 3. Création du Cours
    // Sécurité : l'enseignant ne peut pas publier directement
    const safeStatus = (status === 'publié') ? 'pending' : (status || 'brouillon');
    const newCourse = await Course.create({
      titre,
      description,
      niveau,
      categorie,
      langue: langue || 'Français',
      prix: prix ? Number(prix) : 0,
      objectifs: objectifsData,
      prerequis: prerequisData,
      imageCours: imageCoursPath,
      status: safeStatus,
      enseignant_id: req.user._id,
      dureeTotale: dureeTotale,
      nbLecons: nbLecons,
    });

    // 4. Boucle sur les leçons pour les créer
    for (const [index, data] of leconsData.entries()) {
      // Regrouper les fichiers par type pour cette leçon
      const videosFiles = allFiles.filter((f) => f.fieldname === `videos_${index}`);
      const pdfFile = allFiles.find((f) => f.fieldname === `pdf_${index}`);
      const audioFile = allFiles.find((f) => f.fieldname === `audio_${index}`);

      const uploadedVideoPaths = videosFiles.map((f) => f.path);
      const pdfPath = pdfFile ? pdfFile.path : null;
      const audioPath = audioFile ? audioFile.path : null;

      let fileIndex = 0;
      const finalVideos = [];
      const vDataArr = data.videosData || [];
      
      for (const vData of vDataArr) {
        if (vData.hasFile) {
           finalVideos.push({
              url: uploadedVideoPaths[fileIndex] || '',
              titre: vData.titre || '',
              duree: vData.duree && !isNaN(vData.duree) ? Number(vData.duree) : 0
           });
           fileIndex++;
        } else if (vData.url) {
           finalVideos.push({
              url: vData.url,
              titre: vData.titre || '',
              duree: vData.duree && !isNaN(vData.duree) ? Number(vData.duree) : 0
           });
        }
      }

      // Ignorer les leçons complètement vides (sans titre et sans contenu)
      const hasContent = finalVideos.length > 0 || pdfPath || audioPath;
      const hasTitle = data.titre && data.titre.trim();
      if (!hasTitle && !hasContent) continue;

      // Utiliser un titre par défaut si la leçon a du contenu mais pas de titre
      const lessonTitre = hasTitle ? data.titre.trim() : `Leçon ${index + 1}`;

      // Champ principal pour compatibilité ancienne structure
      const urlMedia = (finalVideos.length > 0 && finalVideos[0].url) ? finalVideos[0].url : (pdfPath || audioPath || '');

      let typeContenu = 'Multiple';
      if (finalVideos.length && !pdfPath && !audioPath) typeContenu = 'Vidéo';
      else if (!finalVideos.length && pdfPath && !audioPath) typeContenu = 'PDF';
      else if (!finalVideos.length && !pdfPath && audioPath) typeContenu = 'Audio';

      const newLesson = await Lesson.create({
        cours_id: newCourse._id,
        titre: lessonTitre,
        typeContenu,
        urlMedia: urlMedia,
        videos: finalVideos,
        pdfPath,
        audioPath,
        ordre: index + 1,
      });

      // Si la leçon a un Quiz, on le crée en utilisant l'ID de la leçon toute neuve
      if (data.hasQuiz && data.quiz) {
        await Quiz.create({
          lecon_id: newLesson._id,
          titre: data.quiz.titre,
          description: data.quiz.description,
          questions: (data.quiz.questions || []).map((q) => ({
            texte: q.texte,
            points: q.points,
            reponses: q.reponses,
          })),
        });
      }
    }

    res.status(201).json({
      message: "Tout a été enregistré avec succès !",
      courseId: newCourse._id,
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({ message: "Erreur de validation", errors: messages });
    }
    console.error('CRASH 500 CREATE COURSE: ', error);
    return res.status(500).json({
      message: "Erreur serveur",
      error: error.message,
      stack: error.stack,
    });
  }
};

// Lecture d'une leçon spécifique pour l'étudiant
const getLessonForStudent = async (req, res) => {
  try {
    const { courseId, lessonId } = req.params;
    const mongoose = require('mongoose');

    if (!mongoose.Types.ObjectId.isValid(courseId) || !mongoose.Types.ObjectId.isValid(lessonId)) {
      return res.status(400).json({ message: "ID de cours ou de leçon invalide" });
    }

    const userId = req.user?._id || req.user?.id;

    if (!userId) {
      return res.status(401).json({ message: "Utilisateur non authentifié" });
    }

    // Verify course exists
    const course = await Course.findById(courseId).lean();
    if (!course) {
      return res.status(404).json({ message: "Cours non trouvé" });
    }

    // Verify user is enrolled OR is the teacher OR is Admin
    const isEnrolled = course.participants && course.participants.some(p => String(p) === String(userId));
    const isTeacher = String(course.enseignant_id) === String(userId);
    const isAdmin = req.user?.role === 'Admin';
    
    if (!isEnrolled && !isTeacher && !isAdmin) {
      return res.status(403).json({ message: "Accès refusé. Vous n'êtes pas inscrit à ce cours." });
    }

    // Fetch the lesson
    const currentLesson = await Lesson.findById(lessonId).lean();
    if (!currentLesson || String(currentLesson.cours_id) !== String(courseId)) {
      return res.status(404).json({ message: "Leçon non trouvée pour ce cours" });
    }

    // Determine the next lesson based on 'ordre'
    const nextLesson = await Lesson.findOne({
      cours_id: courseId,
      ordre: { $gt: currentLesson.ordre }
    }).sort({ ordre: 1 }).lean();

    // Map resources for the frontend (PDF, audio, etc.)
    const resources = [];
    if (currentLesson.pdfPath) {
       resources.push({
         type: 'pdf',
         nom: currentLesson.titre + ' - Document',
         url: serverAssetUrl(currentLesson.pdfPath),
         taille: 'PDF'
       });
    }
    if (currentLesson.audioPath) {
       resources.push({
         type: 'audio',
         nom: currentLesson.titre + ' - Audio',
         url: serverAssetUrl(currentLesson.audioPath),
         taille: 'Audio'
       });
    }

    // videoUrl logic (handling the array of videos)
    let videoUrl = null;
    if (currentLesson.videos && currentLesson.videos.length > 0) {
      const firstVideo = currentLesson.videos[0];
      videoUrl = serverAssetUrl(typeof firstVideo === 'string' ? firstVideo : firstVideo?.url);
    }

    const lessonPayload = {
      _id: currentLesson._id,
      titre: currentLesson.titre,
      description: currentLesson.description || 'Apprenez à maîtriser ce concept grâce à la vidéo et ses ressources associées.',
      moduleIndex: currentLesson.ordre,
      videoUrl,
      resources,
      nextLessonId: nextLesson ? nextLesson._id : null,
      nextLessonTitle: nextLesson ? nextLesson.titre : null
    };

    const allCourseLessons = await Lesson.find({ cours_id: courseId }, '_id titre duree ordre').sort({ ordre: 1 }).lean();

    return res.status(200).json({
      course: { titre: course.titre },
      lesson: lessonPayload,
      moduleLessons: allCourseLessons
    });

  } catch (error) {
    console.error('Erreur getLessonForStudent:', error);
    return res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
};

// Ajouter un avis à un cours
const addReview = async (req, res) => {
  try {
    const courseId = req.params.id;
    const userId = req.user?._id || req.user?.id;
    const { note, commentaire } = req.body;

    if (!userId) {
      return res.status(401).json({ message: "Utilisateur non authentifié" });
    }

    if (note < 1 || note > 5) {
      return res.status(400).json({ message: "La note doit être comprise entre 1 et 5." });
    }

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: "Cours introuvable." });
    }

    // Vérifier que l'utilisateur est bien participant
    const isEnrolled = course.participants && course.participants.some(p => String(p) === String(userId));
    if (!isEnrolled) {
      return res.status(403).json({ message: "Vous devez être inscrit pour laisser un avis." });
    }

    // Vérifier s'il n'a pas déjà laissé un avis
    const alreadyReviewed = course.avis && course.avis.some(a => String(a.etudiant_id) === String(userId));
    if (alreadyReviewed) {
      return res.status(400).json({ message: "Vous avez déjà laissé un avis pour ce cours." });
    }

    // Ajouter l'avis
    course.avis.push({
      etudiant_id: userId,
      note: Number(note),
      commentaire
    });

    course.nbAvis = course.avis.length;
    course.rating = Number((course.avis.reduce((acc, curr) => acc + curr.note, 0) / course.nbAvis).toFixed(1));

    await course.save();

    await course.populate('avis.etudiant_id', 'nom_complet nom email');

    return res.status(200).json({ message: "Avis ajouté avec succès !", course });
  } catch (error) {
    console.error('Erreur addReview:', error);
    return res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
};

// Récupérer les remarques d'un cours (pour l'enseignant propriétaire)
const getCourseRemarques = async (req, res) => {
  try {
    const teacherId = req.user?._id || req.user?.id;
    if (!teacherId) {
      return res.status(401).json({ message: 'Utilisateur non authentifié' });
    }

    const course = await Course.findById(req.params.id).select('remarques enseignant_id titre status');
    if (!course) {
      return res.status(404).json({ message: 'Cours non trouvé' });
    }
    if (String(course.enseignant_id) !== String(teacherId)) {
      return res.status(403).json({ message: 'Accès refusé' });
    }

    // Marquer les remarques comme lues
    await Course.findByIdAndUpdate(req.params.id, {
      $set: { 'remarques.$[].lu': true }
    });

    return res.json({
      remarques: course.remarques || [],
      titreCours: course.titre,
      status: course.status,
    });
  } catch (error) {
    console.error('Erreur getCourseRemarques:', error);
    return res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
};

// Étudiants inscrits aux cours de l'enseignant avec progressions
const getMyStudents = async (req, res) => {
  try {
    const teacherId = req.user?._id || req.user?.id;
    if (!teacherId) {
      return res.status(401).json({ message: "Utilisateur non authentifié" });
    }

    const { User } = require('../models/User');

    const courses = await Course.find({ enseignant_id: teacherId })
      .select('_id titre status participants prix rating avis')
      .lean();

    if (!courses.length) {
      return res.json({ students: [], courses: [], summary: { totalStudents: 0, activeStudents: 0, inactiveStudents: 0 } });
    }

    const courseIds = courses.map(c => c._id);

    // Collect unique participant IDs
    const participantSet = new Set();
    courses.forEach(c => (c.participants || []).forEach(p => participantSet.add(p.toString())));
    const participantIds = [...participantSet];

    if (!participantIds.length) {
      return res.json({
        students: [],
        courses: courses.map(c => ({ _id: c._id, titre: c.titre, status: c.status })),
        summary: { totalStudents: 0, activeStudents: 0, inactiveStudents: 0 }
      });
    }

    const users = await User.find({ _id: { $in: participantIds } })
      .select('_id nom_complet email image')
      .lean();
    const usersMap = {};
    users.forEach(u => { usersMap[u._id.toString()] = u; });

    const progressions = await Progression.find({
      etudiant_id: { $in: participantIds },
      cours_id: { $in: courseIds }
    }).lean();

    const lessonCounts = await Lesson.aggregate([
      { $match: { cours_id: { $in: courseIds } } },
      { $group: { _id: '$cours_id', count: { $sum: 1 } } }
    ]);
    const lessonCountMap = {};
    lessonCounts.forEach(lc => { lessonCountMap[lc._id.toString()] = lc.count; });

    const now = new Date();
    const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);

    const students = participantIds.map(pid => {
      const user = usersMap[pid];
      if (!user) return null;

      const enrollments = [];
      courses.forEach(course => {
        if (!(course.participants || []).some(p => p.toString() === pid)) return;

        const prog = progressions.find(p =>
          p.etudiant_id.toString() === pid &&
          p.cours_id.toString() === course._id.toString()
        );

        const review = (course.avis || []).find(a => a.etudiant_id?.toString() === pid);

        enrollments.push({
          courseId: course._id,
          courseTitle: course.titre,
          courseStatus: course.status,
          enrolledAt: prog?.dateInscription || prog?.createdAt || null,
          completion: prog?.progression || 0,
          lessonsCompleted: prog?.completedLessons?.length || 0,
          totalLessons: lessonCountMap[course._id.toString()] || 0,
          rating: review?.note || null,
          lastActivity: prog?.updatedAt || null
        });
      });

      if (!enrollments.length) return null;

      const lastActivity = enrollments
        .map(e => e.lastActivity)
        .filter(Boolean)
        .sort((a, b) => new Date(b) - new Date(a))[0];

      return {
        _id: user._id,
        name: user.nom_complet || 'Étudiant',
        email: user.email,
        image: user.image,
        enrollments,
        status: lastActivity && new Date(lastActivity) > sevenDaysAgo ? 'active' : 'inactive',
        lastActive: lastActivity
      };
    }).filter(Boolean);

    return res.json({
      students,
      courses: courses.map(c => ({ _id: c._id, titre: c.titre, status: c.status })),
      summary: {
        totalStudents: students.length,
        activeStudents: students.filter(s => s.status === 'active').length,
        inactiveStudents: students.filter(s => s.status !== 'active').length
      }
    });

  } catch (error) {
    console.error('Erreur getMyStudents:', error);
    return res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
};

module.exports = {
  getPublicCourseById,
  getCourseById,
  enrollInCourse,
  createCourse,
  updateCourse,
  deleteCourse,
  getAllCourses,
  getMyCourses,
  createFullCourse,
  updateFullCourse,
  getLessonForStudent,
  addReview,
  getCourseRemarques,
  getMyStudents,
};
