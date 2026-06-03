const mongoose = require('mongoose');

const flashcardSchema = new mongoose.Schema({
  lecon_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Lesson',
    required: true
  },
  cours_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: true
  },
  cartes: [{
    question: { type: String, required: true },
    reponse:  { type: String, required: true },
    ordre:    { type: Number, default: 0 }
  }],
  generePar: { type: String, default: 'mistral' },
  modifieLe: { type: Date, default: Date.now }
}, { timestamps: true });

// Une seule entrée par leçon
flashcardSchema.index({ lecon_id: 1 }, { unique: true });

module.exports = mongoose.model('Flashcard', flashcardSchema);