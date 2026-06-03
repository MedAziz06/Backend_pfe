const Progression = require('../models/Progression');
const Course = require('../models/Course');
const Lesson = require('../models/Lesson');
const mongoose = require('mongoose');
const { Student } = require('../models/User'); // Importation du modèle Étudiant

// --- 1. S'INSCRIRE À UN COURS ---
exports.enrollInCourse = async (req, res) => {
    try {
        const { cours_id } = req.body;
        const etudiant_id = req.user._id; // Récupéré via le token JWT

        // Vérifier si le cours existe
        const course = await Course.findById(cours_id);
        if (!course) {
            return res.status(404).json({ message: "Cours introuvable." });
        }

        // Vérifier si l'étudiant est déjà inscrit
        const existingEnrollment = await Progression.findOne({ etudiant_id, cours_id });
        if (existingEnrollment) {
            return res.status(400).json({ message: "Vous êtes déjà inscrit à ce cours." });
        }

        // Créer l'inscription
        const newEnrollment = new Progression({
            etudiant_id,
            cours_id,
            progression: 0
        });

        await newProgression.save();
        res.status(201).json({ message: "Inscription réussie !", enrollment: newEnrollment });
    } catch (error) {
        res.status(500).json({ message: "Erreur lors de l'inscription.", error: error.message });
    }
};

// --- 2. METTRE À JOUR LA PROGRESSION ---
exports.updateProgression = async (req, res) => {
    try {
        const { cours_id, progression } = req.body;
        const etudiant_id = req.user._id;

        // 1. Mettre à jour la progression du cours spécifique
        const enrollment = await Progression.findOneAndUpdate(
            { etudiant_id, cours_id },
            { progression: progression },
            { new: true }
        );

        if (!enrollment) {
            return res.status(404).json({ message: "Inscription introuvable." });
        }

        // 2. CALCULER LA PROGRESSION GLOBALE (Moyenne)
        const allEnrollments = await Progression.find({ etudiant_id });
        
        const totalProgression = allEnrollments.reduce((acc, curr) => acc + curr.progression, 0);
        const moyenneGlobale = Math.round(totalProgression / allEnrollments.length);

        // 3. METTRE À JOUR LE PROFIL DE L'ÉTUDIANT
        await Student.findByIdAndUpdate(etudiant_id, { progression: moyenneGlobale });

        res.status(200).json({ 
            message: "Progression mise à jour (Cours et Global).", 
            progressionCours: Progression.progression,
            progressionGlobale: moyenneGlobale 
        });

    } catch (error) {
        res.status(500).json({ message: "Erreur serveur.", error: error.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// --- 3. MARQUER UNE VIDÉO COMME VUE ---
// @route  POST /api/enrollments/video-vue
// @body   { coursId, lessonId, videoId }
// @access Private (Étudiant)
// ─────────────────────────────────────────────────────────────────────────────
exports.markVideoWatched = async (req, res) => {
    try {
        const { coursId, lessonId, videoId } = req.body;
        const etudiant_id = req.user._id;

        // Validation
        if (!coursId || !lessonId || !videoId) {
            return res.status(400).json({ message: "coursId, lessonId et videoId sont obligatoires." });
        }
        if (
            !mongoose.Types.ObjectId.isValid(coursId) ||
            !mongoose.Types.ObjectId.isValid(lessonId) ||
            !mongoose.Types.ObjectId.isValid(videoId)
        ) {
            return res.status(400).json({ message: "ID invalide." });
        }

        // Trouver l'enrollment
        const enrollment = await Progression.findOne({ etudiant_id, cours_id: coursId });
        if (!enrollment) {
            return res.status(404).json({ message: "Inscription introuvable." });
        }

        // Trouver ou créer l'entrée lessonsProgress pour cette leçon
        let lessonProgress = Progression.lessonsProgress.find(
            lp => lp.lesson_id.toString() === lessonId
        );

        if (!lessonProgress) {
            Progression.lessonsProgress.push({
                lesson_id: new mongoose.Types.ObjectId(lessonId),
                watchedVideos: [],
                completee: false
            });
            lessonProgress = Progression.lessonsProgress[Progression.lessonsProgress.length - 1];
        }

        // Ajouter la vidéo sans doublon
        const alreadyWatched = lessonProgress.watchedVideos.some(
            vid => vid.toString() === videoId
        );
        if (!alreadyWatched) {
            lessonProgress.watchedVideos.push(new mongoose.Types.ObjectId(videoId));
        }

        // Récupérer la leçon pour connaître le nombre total de vidéos
        const lesson = await Lesson.findById(lessonId);
        if (!lesson) {
            return res.status(404).json({ message: "Leçon introuvable." });
        }

        const totalVideos = lesson.videos ? lesson.videos.length : 0;
        const watchedCount = lessonProgress.watchedVideos.length;
        const lessonComplete = totalVideos > 0 && watchedCount >= totalVideos;

        // Si toutes les vidéos vues → marquer la leçon comme complétée
        if (lessonComplete && !lessonProgress.completee) {
            lessonProgress.completee = true;

            // Ajouter dans completedLessons si pas déjà présent
            const alreadyCompleted = Progression.completedLessons.some(
                id => id.toString() === lessonId
            );
            if (!alreadyCompleted) {
                Progression.completedLessons.push(new mongoose.Types.ObjectId(lessonId));
            }

            // Recalculer la progression globale du cours
            const totalLessons = await Lesson.countDocuments({ cours_id: coursId });
            if (totalLessons > 0) {
                Progression.progression = Math.round(
                    (Progression.completedLessons.length / totalLessons) * 100
                );
            }
        }

        await Progression.save();

        return res.status(200).json({
            message: alreadyWatched ? "Vidéo déjà marquée." : "Vidéo marquée comme vue.",
            watchedVideos: lessonProgress.watchedVideos.map(id => id.toString()),
            lessonComplete,
            progression: Progression.progression
        });

    } catch (error) {
        console.error("Erreur markVideoWatched:", error);
        res.status(500).json({ message: "Erreur serveur.", error: error.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// --- 4. RÉCUPÉRER LA PROGRESSION D'UNE LEÇON ---
// @route  GET /api/enrollments/lesson-progress/:lessonId?coursId=...
// @access Private (Étudiant)
// ─────────────────────────────────────────────────────────────────────────────
exports.getLessonProgress = async (req, res) => {
    try {
        const { lessonId } = req.params;
        const { coursId } = req.query;
        const etudiant_id = req.user._id;

        if (!lessonId || !coursId) {
            return res.status(400).json({ message: "lessonId et coursId sont obligatoires." });
        }

        const enrollment = await Progression.findOne({ etudiant_id, cours_id: coursId });
        if (!enrollment) {
            // Pas d'inscription = aucune vidéo vue
            return res.status(200).json({ watchedVideos: [], lessonComplete: false });
        }

        const lessonProgress = enrollment.lessonsProgress.find(
            lp => lp.lesson_id.toString() === lessonId
        );

        if (!lessonProgress) {
            return res.status(200).json({
                watchedVideos: [],
                lessonComplete: false,
                percentage: 0,
                lastTime: 0
            });
        }

        const lesson = await Lesson.findById(lessonId).select('videos');
        const totalVideos = lesson?.videos?.length || 0;
        const watchedCount = lessonProgress.watchedVideos ? lessonProgress.watchedVideos.length : 0;
        
        let realPct = 0;
        if (totalVideos > 0) {
            realPct = Math.min(100, Math.round((watchedCount / totalVideos) * 100));
        } else if (lessonProgress.completee) {
            realPct = 100;
        }
        
        const isRealComplete = (totalVideos > 0 && watchedCount >= totalVideos) || (totalVideos === 0 && lessonProgress.completee);

        // Contrainte sécurité : % jamais > 100 ni < 0
        const safePercentage = Math.min(100, Math.max(0, realPct));
        const safeLastTime   = Math.max(0, lessonProgress.lastTime || 0);

        return res.status(200).json({
            watchedVideos: lessonProgress.watchedVideos.map(id => id.toString()),
            lessonComplete: isRealComplete,
            percentage: safePercentage,
            lastTime: safeLastTime
        });

    } catch (error) {
        console.error("Erreur getLessonProgress:", error);
        res.status(500).json({ message: "Erreur serveur.", error: error.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// --- 5. ENREGISTRER LE RÉSULTAT D'UN QUIZ ---
// @route  POST /api/progress/save-quiz-result  (ou /api/enrollments/save-quiz-result)
// @body   { coursId, quizId, lessonId, score, total }
// @access Private (Étudiant)
// ─────────────────────────────────────────────────────────────────────────────
exports.saveQuizResult = async (req, res) => {
    try {
        const { coursId, quizId, lessonId, score, total } = req.body;
        const etudiant_id = req.user._id;

        if (!coursId || score === undefined || total === undefined) {
            return res.status(400).json({ message: "coursId, score et total sont obligatoires." });
        }

        const enrollment = await Progression.findOne({ etudiant_id, cours_id: coursId });
        if (!enrollment) {
            return res.status(404).json({ message: "Inscription introuvable." });
        }

        const numericScore = Number(score);
        const now = new Date();

        // Chercher si un résultat existe déjà pour ce quiz/leçon
        const existingIndex = enrollment.quizResults.findIndex(
            qr => (quizId && qr.quiz_id?.toString() === quizId) ||
                  (lessonId && qr.lessonId?.toString() === lessonId)
        );

        let resultEntry;
        let isFirstAttempt = false;

        if (existingIndex >= 0) {
            // ── Tentative suivante : conserver firstScore, incrémenter attempts ──
            const existing = enrollment.quizResults[existingIndex];
            resultEntry = {
                quiz_id:      quizId  ? new mongoose.Types.ObjectId(quizId)  : existing.quiz_id,
                lessonId:     lessonId ? new mongoose.Types.ObjectId(lessonId) : existing.lessonId,
                firstScore:   existing.firstScore ?? existing.lastScore ?? existing.score ?? numericScore,
                lastScore:    numericScore,
                score:        numericScore,      // champ legacy
                attempts:     (existing.attempts || 1) + 1,
                firstPassedAt: existing.firstPassedAt || existing.completedAt || now,
                completedAt:  now,
                total:        Number(total)
            };
            enrollment.quizResults[existingIndex] = resultEntry;
        } else {
            // ── Première tentative ──
            isFirstAttempt = true;
            resultEntry = {
                quiz_id:      quizId  ? new mongoose.Types.ObjectId(quizId)  : undefined,
                lessonId:     lessonId ? new mongoose.Types.ObjectId(lessonId) : undefined,
                firstScore:   numericScore,
                lastScore:    numericScore,
                score:        numericScore,      // champ legacy
                attempts:     1,
                firstPassedAt: now,
                completedAt:  now,
                total:        Number(total)
            };
            enrollment.quizResults.push(resultEntry);
        }

        await enrollment.save();

        return res.status(200).json({
            message: isFirstAttempt ? "Résultat quiz enregistré." : "Résultat quiz mis à jour.",
            quizResult: resultEntry,
            isFirstAttempt
        });

    } catch (error) {
        console.error("Erreur saveQuizResult:", error);
        res.status(500).json({ message: "Erreur serveur.", error: error.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// --- 6. RÉCUPÉRER L'ENROLLMENT COMPLET D'UN COURS ---
// @route  GET /api/enrollments/course/:courseId
// @access Private (Étudiant)
// ─────────────────────────────────────────────────────────────────────────────
exports.getCourseEnrollment = async (req, res) => {
    try {
        const { courseId } = req.params;
        const etudiant_id = req.user._id;

        if (!courseId) {
            return res.status(400).json({ message: "courseId est obligatoire." });
        }

        const enrollment = await Progression.findOne({ etudiant_id, cours_id: courseId });
        if (!enrollment) {
            return res.status(200).json({ lessonsProgress: [] });
        }

        return res.status(200).json(enrollment);

    } catch (error) {
        console.error("Erreur getCourseEnrollment:", error);
        res.status(500).json({ message: "Erreur serveur.", error: error.message });
    }
};