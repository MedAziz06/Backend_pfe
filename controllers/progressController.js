const Progression = require('../models/Progression');
const Inscription = require('../models/Inscription');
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
            ? (Number.isNaN(Number(percentage)) ? 0 : Math.min(100, Math.max(0, Number(percentage))))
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

        // ── Étape 1 : S'assurer que le doc Progression existe ────────────────
        await Progression.findOneAndUpdate(
            { etudiant_id: studentId, cours_id: courseId },
            {
                $setOnInsert: {
                    progression: 0,
                    lessonsProgress: [],
                    quizResults: []
                }
            },
            { upsert: true }
        );

        // ── Étape 1.5 : S'assurer que l'entrée lessonsProgress existe ────────
        await Progression.updateOne(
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
            }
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
            new: true
        };

        if (usesArrayFilter) {
            queryOptions.arrayFilters = [{ 'elem.lesson_id': lessonObjId }];
        }

        let updated = await Progression.findOneAndUpdate(
            { etudiant_id: studentId, cours_id: courseId },
            updateDoc,
            queryOptions
        );

        if (!updated) {
            return res.status(404).json({ message: "Inscription introuvable." });
        }

        // ── Calcul automatique de "completee" et "percentage" ───────────────────────
        let currentLp = updated.lessonsProgress.find(e => e.lesson_id.toString() === lessonId);
        if (currentLp) {
            const lessonObj = await Lesson.findById(lessonId).select('videos');
            if (lessonObj) {
                const totalVideos = lessonObj.videos ? lessonObj.videos.length : 0;
                const watchedCount = currentLp.watchedVideos ? currentLp.watchedVideos.length : 0;
                
                let realPct = 0;
                if (totalVideos > 0) {
                    realPct = Math.min(100, Math.round((watchedCount / totalVideos) * 100));
                } else if (currentLp.completee || completee) {
                    realPct = 100;
                }

                const isComplete = (totalVideos > 0 && watchedCount >= totalVideos) || (totalVideos === 0 && (currentLp.completee || completee));

                currentLp.percentage = realPct;
                currentLp.completee = isComplete;

                updated = await Progression.findOneAndUpdate(
                    { etudiant_id: studentId, cours_id: courseId },
                    {
                        $set: { 
                            'lessonsProgress.$[elem].percentage': realPct,
                            'lessonsProgress.$[elem].completee': isComplete
                        },
                        ...(isComplete && { $addToSet: { completedLessons: lessonObjId } })
                    },
                    { new: true, arrayFilters: [{ 'elem.lesson_id': lessonObjId }] }
                );
            }
        }

        // ── Recalcul de la progression globale du cours ─────────────────────
        const totalLessons = await Lesson.countDocuments({ cours_id: courseId });
        let newProgression = updated.progression;
        if (totalLessons > 0) {
            const sumPct = updated.lessonsProgress.reduce(
                (acc, e) => acc + (e.completee ? 100 : Math.min(100, Math.max(0, Number(e.percentage) || 0))), 0
            );
            newProgression = Math.min(100, Math.round(sumPct / totalLessons));

            await Progression.updateOne(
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
                ? { percentage: lp.percentage, completee: lp.completee, watchedVideos: lp.watchedVideos }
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

        // ── ÉTAPE 0 : Vérifier que l'étudiant est inscrit ──────────────────
        // Compatible avec les 2 systèmes : Inscription (nouveau) et Progression (ancien)
        const inscription = await Inscription.findOne({
            etudiant_id: studentId,
            cours_id:    courseId,
            statut:      'active'
        });
        const progressionExistante = await Progression.findOne({
            etudiant_id: studentId,
            cours_id:    courseId
        });

        if (!inscription && !progressionExistante) {
            return res.status(403).json({ message: 'Aucune inscription trouvée.' });
        }

        // ── Contraintes de sécurité ─────────────────────────────────────────
        const lt       = Math.max(0, Number(lastTime) || 0);
        const safeTime = Math.max(0, Number(additionalTime) || 0);

        const lessonObjId = new mongoose.Types.ObjectId(lessonId);

        // ── Étape 1 : S'assurer que le doc Progression existe ────────────────
        await Progression.findOneAndUpdate(
            { etudiant_id: studentId, cours_id: courseId },
            {
                $setOnInsert: {
                    progression: 0,
                    lessonsProgress: [],
                    quizResults: []
                }
            },
            { upsert: true }
        );

        // ── Étape 1.5 : S'assurer que l'entrée lessonsProgress existe ────────
        await Progression.updateOne(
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
            }
        );

        // ── Étape 2 : Mise à jour atomique ($inc temps + $set lastTime) ──
        const updated = await Progression.findOneAndUpdate(
            { etudiant_id: studentId, cours_id: courseId },
            {
                $inc: { totalTimeSpent: safeTime },
                $set: {
                    'lessonsProgress.$[elem].lastTime': lt
                }
            },
            {
                new: true,
                arrayFilters: [{ 'elem.lesson_id': lessonObjId }]
            }
        );

        if (!updated) {
            return res.status(404).json({ message: "Impossible de sauvegarder la progression." });
        }

        // ── Recalcul progression globale ────────────────────────────────────
        const totalLessons = await Lesson.countDocuments({ cours_id: courseId });
        let newProgression = updated.progression;
        if (totalLessons > 0) {
            const sumPct = updated.lessonsProgress.reduce(
                (acc, e) => acc + (e.completee ? 100 : Math.min(100, Math.max(0, Number(e.percentage) || 0))), 0
            );
            newProgression = Math.min(100, Math.round(sumPct / totalLessons));
            await Progression.updateOne(
                { etudiant_id: studentId, cours_id: courseId },
                { $set: { progression: newProgression } }
            );
        }

        const lp = updated.lessonsProgress.find(
            e => e.lesson_id.toString() === lessonId
        );

        return res.status(200).json({
            message: "Progression enregistrée.",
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

        // On récupère d'abord les cours où l'étudiant est activement inscrit
        const Inscription = require('../models/Inscription');
        const inscriptions = await Inscription.find({ etudiant_id: studentId, statut: 'active' }).lean();
        const activeCoursIds = inscriptions.map(i => i.cours_id);

        const progressions = await Progression.find({ 
            etudiant_id: studentId,
            cours_id: { $in: activeCoursIds }
        })
            .populate({
                path: 'cours_id',
                select: 'titre image description'
            })
            .populate({
                path: 'lessonsProgress.lesson_id',
                select: 'titre'
            })
            .lean();

        // On ignore aussi les cours supprimés (cours_id null)
        const validProgressions = progressions.filter(p => p.cours_id);

        // Récupérer toutes les leçons pour ces cours pour être sûr de les afficher toutes (même celles à 0%)
        const allLessonsForCourses = await Lesson.find({ cours_id: { $in: activeCoursIds } }).sort({ ordre: 1 }).lean();

        // Dédupliquer
        const seen = new Map();
        for (const p of validProgressions) {
            const key = String(p.cours_id?._id || p.cours_id);
            if (!seen.has(key) || p.progression > seen.get(key).progression) {
                seen.set(key, p);
            }
        }
        const unique = Array.from(seen.values());

        // Transformer pour correspondre à ce qu'attend StudentProgress.jsx
        const coursesProgress = unique.map(p => {
            const courseIdStr = String(p.cours_id?._id || p.cours_id);
            const courseLessons = allLessonsForCourses.filter(l => String(l.cours_id) === courseIdStr);

            let calculatedProgression = 0;
            if (courseLessons.length > 0) {
                const sumPct = courseLessons.reduce((sum, lesson) => {
                    const lp = (p.lessonsProgress || []).find(l => String(l.lesson_id?._id || l.lesson_id) === String(lesson._id));
                    const totalVids = lesson.videos?.length || 0;
                    let realPct = 0;
                    if (totalVids > 0) {
                        const watchedCount = lp?.watchedVideos?.length || 0;
                        realPct = Math.min(100, Math.round((watchedCount / totalVids) * 100));
                    } else if (lp?.completee) {
                        realPct = 100;
                    }
                    return sum + realPct;
                }, 0);
                calculatedProgression = Math.min(100, Math.round(sumPct / courseLessons.length));
            }

            const mergedLessonsProgress = courseLessons.map(lesson => {
                const lp = (p.lessonsProgress || []).find(l => String(l.lesson_id?._id || l.lesson_id) === String(lesson._id));
                const totalVids = lesson.videos?.length || 0;
                let realPct = 0;
                if (totalVids > 0) {
                    const watchedCount = lp?.watchedVideos?.length || 0;
                    realPct = Math.min(100, Math.round((watchedCount / totalVids) * 100));
                } else if (lp?.completee) {
                    realPct = 100;
                }
                return {
                    lesson_id: lesson._id,
                    title: lesson.titre || '',
                    percentage: realPct,
                    progress: realPct
                };
            });

            return {
                _id: p._id,
                id: courseIdStr,
                title: p.cours_id?.titre || 'Cours',
                image: p.cours_id?.image || '',
                progression: calculatedProgression,
                progress: calculatedProgression,
                lessonsProgress: mergedLessonsProgress,
                quizResults: (p.quizResults || []).map(qr => ({
                    quiz_id:      qr.quiz_id,
                    lessonId:     qr.lessonId,
                    firstScore:   qr.firstScore ?? qr.score ?? null,   // Score 1ère tentative
                    lastScore:    qr.lastScore  ?? qr.score ?? null,   // Score dernière tentative
                    score:        qr.score,                             // legacy
                    attempts:     qr.attempts   ?? 1,                  // Nombre de répétitions
                    firstPassedAt: qr.firstPassedAt || qr.completedAt,
                    completedAt:  qr.completedAt,
                    total:        qr.total
                }))
            };
        });

        const allLessons = coursesProgress.flatMap(c => c.lessonsProgress);
        const leconsCompletees = allLessons.filter(l => (l.percentage || 0) >= 100).length;
        const totalLessonsCount = await Lesson.countDocuments({ cours_id: { $in: activeCoursIds } });

        // Calculer statsGlobale (somme de tous les % de leçons divisée par le nombre total de leçons)
        const sumAllPct = allLessons.reduce((sum, l) => sum + Math.min(100, Math.max(0, Number(l.percentage) || 0)), 0);
        const totalProgression = totalLessonsCount > 0
            ? Math.min(100, Math.round(sumAllPct / totalLessonsCount))
            : 0;

        const allQuiz = coursesProgress.flatMap(c => c.quizResults || []);
        const quizReussis = allQuiz.filter(q => (q.score || 0) >= 70).length;
        const scoreMoyen = allQuiz.length > 0
            ? Math.round(allQuiz.reduce((sum, q) => sum + (q.score || 0), 0) / allQuiz.length)
            : 0;

        const totalSeconds = unique.reduce((sum, p) => sum + (p.totalTimeSpent || 0), 0);
        let tempsPasseStr = '0h';
        if (totalSeconds > 0) {
            const h = Math.floor(totalSeconds / 3600);
            const m = Math.floor((totalSeconds % 3600) / 60);
            if (h > 0) tempsPasseStr = `${h}h${m > 0 ? ` ${m}m` : ''}`;
            else tempsPasseStr = `${m}m`;
        }

        res.json({
            statsGlobale: {
                pourcentage: totalProgression,
                leconsCompletees,
                leconsTotales: totalLessonsCount,
                tempsPasse: tempsPasseStr,
                quizReussis,
                scoreMoyen
            },
            coursesProgress
        });

    } catch (error) {
        console.error("Erreur getProgressDashboard:", error);
        res.status(500).json({ message: "Erreur serveur", error: error.message });
    }
};
