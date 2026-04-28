const mongoose = require('mongoose');

const aiPerformanceSchema = new mongoose.Schema({
    etudiant_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User', 
        required: true 
    },
    // On rend lecon_id optionnel car le Tajwid peut être un exercice indépendant
    lecon_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Lesson'
    },
    surahKey: { 
        type: String, 
        required: true, 
        enum: ['ikhlas', 'falaq', 'nas'] 
    },
    typeExercice: { 
        type: String, 
        default: "Tajweed" 
    },
    score: { 
        type: Number, 
        required: true 
    },
    // Stockage structuré des erreurs pour l'affichage Frontend
    erreursDetails: [{
        mot: String,
        typeErreur: String, // ex: "Qalqalah", "Ghunnah"
        suggestion: String
    }],
    feedbackGlobal: { 
        type: String 
    },
    dateEvaluation: { 
        type: Date, 
        default: Date.now 
    }
}, { timestamps: true });

module.exports = mongoose.model('AIPerformance', aiPerformanceSchema);