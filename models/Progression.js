const mongoose = require('mongoose');

const progressionSchema = new mongoose.Schema({
    etudiant_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User', 
        required: true 
    },
    cours_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Course', 
        required: true 
    },
    dateInscription: { type: Date, default: Date.now },
    progression: { type: Number, default: 0 }, // Pourcentage global du cours
    totalTimeSpent: { type: Number, default: 0 }, // Temps passé cumulé en secondes
    completedLessons: [{ 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Lesson' 
    }],
    // Suivi granulaire par leçon (vidéos vues + complétude)
    lessonsProgress: [{
        lesson_id: { 
            type: mongoose.Schema.Types.ObjectId, 
            ref: 'Lesson' 
        },
        watchedVideos: [{ 
            type: mongoose.Schema.Types.ObjectId 
        }], // IDs des vidéos regardées
        percentage: { type: Number, default: 0 },  // 0–100 % de lecture de la leçon
        lastTime:   { type: Number, default: 0 },  // Position de reprise en secondes
        completee: { type: Boolean, default: false }
    }],
    quizResults: [{
        quiz_id:     { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz' },
        lessonId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Lesson' },
        score:       { type: Number, required: true }
    }]
}, { timestamps: true });

// Index unique pour s'assurer qu'un étudiant ne peut pas avoir deux progressions pour le même cours
progressionSchema.index({ etudiant_id: 1, cours_id: 1 }, { unique: true });

module.exports = mongoose.model('Progression', progressionSchema);
