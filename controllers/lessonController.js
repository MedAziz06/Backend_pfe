const Lesson = require('../models/Lesson');
const Course = require('../models/Course');

// --- CRÉER UNE LEÇON AVEC MEDIA (BF-COURSE-02) ---
exports.createLesson = async (req, res) => {
    try {
        const { cours_id, titre, typeContenu, ordre } = req.body;

        // 1. Vérifier si le cours existe
        const course = await Course.findById(cours_id);
        if (!course) return res.status(404).json({ message: "Cours introuvable" });

        // 2. SÉCURITÉ : Vérifier que l'enseignant possède bien ce cours
        if (course.enseignant_id.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: "Vous ne pouvez ajouter des leçons qu'à vos propres cours" });
        }

        // 3. Récupérer le chemin du fichier uploadé par Multer
        let urlMedia = "";
        if (req.file) {
            urlMedia = req.file.path; // ex: 'uploads/videos/lecon1.mp4'
        }

        // 4. Créer la leçon
        const newLesson = new Lesson({
            cours_id,
            titre,
            typeContenu,
            urlMedia,
            ordre
        });

        await newLesson.save();
        res.status(201).json({ message: "Leçon ajoutée avec succès", lesson: newLesson });
    } catch (error) {
        res.status(500).json({ message: "Erreur lors de l'ajout de la leçon", error: error.message });
    }
};

// --- RÉCUPÉRER TOUTES LES LEÇONS D'UN COURS UNIQUE ---
exports.getLessonsByCourse = async (req, res) => {
    try {
        const { courseId } = req.params;
        const mongoose = require('mongoose');

        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({ success: false, message: "ID de cours invalide" });
        }

        const lessons = await Lesson.find({ cours_id: courseId }).sort({ ordre: 1 });
        
        // Map elements nicely so `videos` property isn't undefined to appease CourseProgram
        const formattedLessons = lessons.map(lesson => {
            const lessonObj = lesson.toObject();
            return {
                ...lessonObj,
                videos: (lessonObj.videos && lessonObj.videos.length > 0) 
                    ? lessonObj.videos 
                    : (lessonObj.urlMedia ? [lessonObj.urlMedia] : [])
            };
        });

        res.status(200).json({ success: true, lessons: formattedLessons });
    } catch (error) {
        res.status(500).json({ success: false, message: "Erreur lors de la récupération des leçons", error: error.message });
    }
};

// --- RÉCUPÉRER UNE LEÇON PAR SON ID ---
exports.getLessonById = async (req, res) => {
    try {
        const { id } = req.params;
        const mongoose = require('mongoose');
        const Quiz = require('../models/Quiz'); // Important pour charger les quiz

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "ID de leçon invalide." });
        }

        const lesson = await Lesson.findById(id);
        
        if (!lesson) {
            return res.status(404).json({ success: false, message: "Aucune leçon trouvée pour cet identifiant." });
        }

        // Essayer de trouver un quiz lié à cette leçon
        const quiz = await Quiz.findOne({ lecon_id: id });

        res.status(200).json({ ...lesson.toObject(), quiz });
    } catch (error) {
        res.status(500).json({ success: false, message: "Erreur lors de la récupération de la leçon", error: error.message });
    }
};