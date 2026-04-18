const mongoose = require('mongoose');

const reponseSchema = new mongoose.Schema({
    texte: { type: String, required: true },
    estCorrecte: { type: Boolean, default: false } //
});

const questionSchema = new mongoose.Schema({
    texte: { type: String, required: true },
    points: { type: Number, default: 1 },
    reponses: [reponseSchema] // Composition directe
});

const quizSchema = new mongoose.Schema({
    lecon_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Lesson', 
        required: true 
    },
    titre: { type: String, required: true },
    description: { type: String },
    questions: [questionSchema] // Un Quiz contient plusieurs Questions
}, { timestamps: true });

module.exports = mongoose.model('Quiz', quizSchema);