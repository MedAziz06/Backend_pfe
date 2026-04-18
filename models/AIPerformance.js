const mongoose = require('mongoose');

const aiPerformanceSchema = new mongoose.Schema({
    etudiant_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User', 
        required: true 
    },
    lecon_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Lesson', 
        required: true 
    },
    typeExercice: { type: String, required: true }, // ex: "Prononciation" [cite: 39]
    score: { type: Number, required: true },
    feedbackPrononciation: { type: String }, // Analyse de l'IA [cite: 39]
    dateEvaluation: { type: Date, default: Date.now } //
}, { timestamps: true });

module.exports = mongoose.model('AIPerformance', aiPerformanceSchema);