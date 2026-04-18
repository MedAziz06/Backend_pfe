const Enrollment = require('../models/Enrollment');
const mongoose = require('mongoose');
const Course = require('../models/Course');
const Lesson = require('../models/Lesson');

// ─────────────────────────────────────────────────────────────────────────────
// @desc    Route PATCH /api/progress/update-progress
//          Sauvegarde atomique :  $inc totalTimeSpent, $addToSet watchedVideos,
//          mise à jour du % et du statut completee d'une leçon.
// @body    { courseId, lessonId, additionalTime?, videoId?, percentage?, completee? }
// @access  Private
// ─────────────────────────────────────────────────────────────────────────────
exports.updateProgress = async (req, res) => {
    try {
        const {
            courseId,
            lessonId,
            additionalTime = 0,
            videoId,
            percentage,
            completee
        } = req.body;

        // ── Validation ──────────────────────────────────────────────────────
        if (!courseId || !lessonId) {
            return res.status(400).json({ message: "courseId et lessonId sont obligatoires." });
        }
        if (!mongoose.Types.ObjectId.isValid(courseId) || !mongoose.Types.ObjectId.isValid(lessonId)) {
            return res.status(400).json({ message: "courseId ou lessonId invalide." });
        }

        const studentId = req.user?._id;
        if (!studentId) {
            return res.status(401).json({ message: "Utilisateur non authentifié." });
        }

        // ── Contraintes de sécurité ─────────────────────────────────────────
        const safeTime = Math.max(0, Number(additionalTime) || 0);
        const safePct  = percentage !== undefined
            ? Math.min(100, Math.max(0, Number(percentage)))
            : undefined;

        // ── Construction du update MongoDB atomique ─────────────────────────
        // $inc : incrémente totalTimeSpent (ne jamais remplacer)
        const incOp  = { totalTimeSpent: safeTime };

        // $addToSet : ajoute videoId dans watchedVideos sans doublon
        const addToSetOp = {};
        if (videoId && mongoose.Types.ObjectId.isValid(videoId)) {
            addToSetOp['lessonsProgress.$[elem].watchedVideos'] =
                new mongoose.Types.ObjectId(videoId);
        }

        // $set : met à jour percentage et completee si fournis
        const setOp = {};
        if (safePct !== undefined) {
            setOp['lessonsProgress.$[elem].percentage'] = safePct;
        }
        if (completee !== undefined) {
            setOp['lessonsProgress.$[elem].completee'] = Boolean(completee);
        }

        const lessonObjId = new mongoose.Types.ObjectId(lessonId);

        // ── Étape 1 : S'assurer que l'entrée lessonsProgress existe (upsert du sous-doc) ──
        // On utilise $addToSet sur le tableau pour éviter les doublons de leçon
        await Enrollment.findOneAndUpdate(
            {
                etudiant_id: studentId,
                cours_id: courseId,
                'lessonsProgress.lesson_id': { $ne: lessonObjId }
            },
            {
                $addToSet: {
                    lessonsProgress: {
                        lesson_id: lessonObjId,
                        watchedVideos: [],
                        percentage: 0,
                        lastTime: 0,
                        completee: false
                    }
                }
            },
            { upsert: false } // on ne crée PAS un enrollment ici
        );

        // ── Étape 2 : Mise à jour atomique avec arrayFilters ────────────────
        const updateDoc = { $inc: incOp };
        let usesArrayFilter = false;

        if (Object.keys(addToSetOp).length > 0) {
            updateDoc.$addToSet = addToSetOp;
            usesArrayFilter = true;
        }
        if (Object.keys(setOp).length > 0) {
            updateDoc.$set = setOp;
            usesArrayFilter = true;
        }

        const queryOptions = {
            new: true,
            upsert: true
        };

        if (usesArrayFilter) {
            queryOptions.arrayFilters = [{ 'elem.lesson_id': lessonObjId }];
        }

        const updated = await Enrollment.findOneAndUpdate(
            { etudiant_id: studentId, cours_id: courseId },
            updateDoc,
            queryOptions
        );

        if (!updated) {
            return res.status(404).json({ message: "Inscription introuvable." });
        }

        // ── Recalcul de la progression globale du cours ─────────────────────
        const totalLessons = await Lesson.countDocuments({ cours_id: courseId });
        let newProgression = updated.progression;
        if (totalLessons > 0) {
            const sumPct = updated.lessonsProgress.reduce(
                (acc, e) => acc + (e.percentage || 0), 0
            );
            newProgression = Math.round(sumPct / totalLessons);

            await Enrollment.updateOne(
                { etudiant_id: studentId, cours_id: courseId },
                { $set: { progression: newProgression } }
            );
        }

        const lp = updated.lessonsProgress.find(
            e => e.lesson_id.toString() === lessonId
        );

        return res.status(200).json({
            message: "Progression sauvegardée avec succès !",
            totalTimeSpent: updated.totalTimeSpent,
            progression: newProgression,
            lessonProgress: lp
                ? { percentage: lp.percentage, completee: lp.completee }
                : null
        });

    } catch (error) {
        console.error("Erreur updateProgress:", error);
        res.status(500).json({
            message: "Erreur lors de la mise à jour de la progression.",
            error: error.message
        });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc    Heartbeat — Sauvegarder % de lecture + temps incrémental
// @route   PATCH /api/progress/update-lesson
// @body    { courseId, lessonId, percentage, lastTime, additionalTime? }
// @access  Private
// ─────────────────────────────────────────────────────────────────────────────
exports.updateLessonProgress = async (req, res) => {
    try {
        const { courseId, lessonId, percentage, lastTime, additionalTime = 0 } = req.body;

        if (!courseId || !lessonId || percentage === undefined) {
            return res.status(400).json({ message: "courseId, lessonId et percentage sont obligatoires." });
        }
        if (!mongoose.Types.ObjectId.isValid(courseId) || !mongoose.Types.ObjectId.isValid(lessonId)) {
            return res.status(400).json({ message: "courseId ou lessonId invalide." });
        }

        const studentId = req.user?._id;
        if (!studentId) {
            return res.status(401).json({ message: "Utilisateur non authentifié." });
        }

        // ── Contraintes de sécurité ─────────────────────────────────────────
        const pct      = Math.min(100, Math.max(0, Number(percentage)));
        const lt       = Math.max(0, Number(lastTime) || 0);
        const safeTime = Math.max(0, Number(additionalTime) || 0);

        const lessonObjId = new mongoose.Types.ObjectId(lessonId);
        const isComplete  = pct >= 95;

        // ── Étape 1 : S'assurer que l'entrée lessonsProgress existe ─────────
        await Enrollment.findOneAndUpdate(
            {
                etudiant_id: studentId,
                cours_id: courseId,
                'lessonsProgress.lesson_id': { $ne: lessonObjId }
            },
            {
                $addToSet: {
                    lessonsProgress: {
                        lesson_id: lessonObjId,
                        watchedVideos: [],
                        percentage: 0,
                        lastTime: 0,
                        completee: false
                    }
                }
            },
            { upsert: false }
        );

        // ── Étape 2 : Mise à jour atomique ($inc temps + $set pct/lastTime) ──
        // On ne rétrograde jamais le % grâce à $max
        const updated = await Enrollment.findOneAndUpdate(
            { etudiant_id: studentId, cours_id: courseId },
            {
                $inc: { totalTimeSpent: safeTime },
                $max: { 'lessonsProgress.$[elem].percentage': pct },
                $set: {
                    'lessonsProgress.$[elem].lastTime': lt,
                    ...(isComplete && { 'lessonsProgress.$[elem].completee': true })
                },
                ...(isComplete && {
                    $addToSet: { completedLessons: lessonObjId }
                })
            },
            {
                new: true,
                upsert: false,
                arrayFilters: [{ 'elem.lesson_id': lessonObjId }]
            }
        );

        if (!updated) {
            return res.status(404).json({ message: "Aucune inscription trouvée." });
        }

        // ── Recalcul progression globale ────────────────────────────────────
        const totalLessons = await Lesson.countDocuments({ cours_id: courseId });
        let newProgression = updated.progression;
        if (totalLessons > 0) {
            const sumPct = updated.lessonsProgress.reduce(
                (acc, e) => acc + (e.percentage || 0), 0
            );
            newProgression = Math.round(sumPct / totalLessons);
            await Enrollment.updateOne(
                { etudiant_id: studentId, cours_id: courseId },
                { $set: { progression: newProgression } }
            );
        }

        const lp = updated.lessonsProgress.find(
            e => e.lesson_id.toString() === lessonId
        );

        return res.status(200).json({
            message: "Progression enregistrée.",
            percentage: lp?.percentage ?? pct,
            lessonComplete: lp?.completee ?? isComplete,
            progression: newProgression,
            totalTimeSpent: updated.totalTimeSpent
        });

    } catch (error) {
        console.error("Erreur updateLessonProgress:", error);
        res.status(500).json({ message: "Erreur lors de la sauvegarde.", error: error.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc    Récupérer le tableau de bord de progression de l'étudiant connecté
// @route   GET /api/progress/dashboard
// @access  Private (protect middleware requis)
// ─────────────────────────────────────────────────────────────────────────────
exports.getProgressDashboard = async (req, res) => {
    try {
        const studentId = req.user._id;

        // 1. Récupérer les inscriptions
        const enrollments = await Enrollment.find({ etudiant_id: studentId })
            .populate({
                path: 'cours_id',
                model: 'Course',
                select: 'titre'
            })
            .lean();

        if (!enrollments || enrollments.length === 0) {
            return res.status(200).json({
                statsGlobale: {
                    pourcentage: 0,
                    leconsCompletees: "0/0",
                    tempsPasse: "0h 0min",
                    quizReussis: 0,
                    scoreMoyen: "0%"
                },
                coursesProgress: []
            });
        }

        let totalLessonsAcrossAllCourses = 0;
        let totalUniqueCompletedLessons  = 0;
        let quizReussis       = 0;
        let sumOfAllScores    = 0;
        let totalQuizAttempts = 0;
        let totalTimeSpentSec = 0;

        const coursesProgress = [];
        const allQuizResults = [];

        for (const enrollment of enrollments) {
            const course = enrollment.cours_id;
            if (!course) continue;

            // On collecte pour le tableau global (en s'assurant que les IDs sont des strings)
            if (enrollment.quizResults && enrollment.quizResults.length > 0) {
                const cleanedQuiz = enrollment.quizResults.map(q => ({
                    ...q,
                    lessonId: q.lessonId?.toString(),
                    quiz_id: q.quiz_id?.toString()
                }));
                allQuizResults.push(...cleanedQuiz);
            }

            const completedSet = new Set(
                (enrollment.completedLessons || [])
                    .filter(Boolean)
                    .map(id => id.toString())
            );
            const uniqueCompletedCount = completedSet.size;

            const courseLessons = await Lesson.find({ cours_id: course._id })
                .sort({ ordre: 1 })
                .lean();

            const courseTotalLessons = courseLessons.length;
            totalLessonsAcrossAllCourses += courseTotalLessons;

            const clampedCompleted = Math.min(uniqueCompletedCount, courseTotalLessons);
            totalUniqueCompletedLessons += clampedCompleted;

            totalTimeSpentSec += Math.max(0, Number(enrollment.totalTimeSpent) || 0);

            const quizByLesson = new Map();
            (enrollment.quizResults || []).forEach(qr => {
                const key = (qr.lessonId || qr.quiz_id)?.toString();
                if (!key) return;
                const score = Number(qr.score) || 0;
                const prev = quizByLesson.get(key);
                if (prev === undefined || score > prev) {
                    quizByLesson.set(key, score);
                }
            });

            quizByLesson.forEach(score => {
                sumOfAllScores += score;
                totalQuizAttempts++;
                if (score >= 70) quizReussis++;
            });

            const lpMap = {};
            (enrollment.lessonsProgress || []).forEach(lp => {
                if (!lp?.lesson_id) return;
                lpMap[lp.lesson_id.toString()] = Math.min(100, Math.max(0, Number(lp.percentage) || 0));
            });

            const mappedLessons = courseLessons.map((lesson, index) => {
                const lessonPct = lpMap[lesson._id.toString()] ?? 0;
                return {
                    id: lesson._id.toString(),
                    title: lesson.titre || `Leçon ${index + 1}`,
                    progress: lessonPct
                };
            });

            let courseProgressPct = courseTotalLessons === 0 ? 0 : Math.round((clampedCompleted / courseTotalLessons) * 100);

            // ── AJOUT CRUCIAL : On construit l'objet cours avec ses quizResults ──
            coursesProgress.push({
                id: course._id.toString(),
                title: course.titre,
                progress: courseProgressPct,
                lessons: mappedLessons,
                completedCount: clampedCompleted,
                totalCount: courseTotalLessons,
                // ON AJOUTE CECI POUR LE FRONTEND
                quizResults: (enrollment.quizResults || []).map(q => ({
                    ...q,
                    lessonId: q.lessonId?.toString()
                }))
            });
        }

        const pourcentageGlobal = totalLessonsAcrossAllCourses > 0
            ? Math.min(100, Math.round((totalUniqueCompletedLessons / totalLessonsAcrossAllCourses) * 100))
            : 0;

        const scoreMoyen = totalQuizAttempts > 0 ? Math.round(sumOfAllScores / totalQuizAttempts) : 0;

        const totalMinutes = Math.floor(totalTimeSpentSec / 60);
        const heures = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;

        return res.status(200).json({
            statsGlobale: {
                pourcentage: pourcentageGlobal,
                leconsCompletees: `${totalUniqueCompletedLessons}/${totalLessonsAcrossAllCourses}`,
                tempsPasse: `${heures}h ${minutes}min`,
                quizReussis,
                scoreMoyen: `${scoreMoyen}%`
            },
            coursesProgress,
            quizResults: allQuizResults
        });

    } catch (error) {
        console.error("Erreur getProgressDashboard:", error);
        res.status(500).json({ message: "Erreur serveur", error: error.message });
    }
};