const mongoose = require('mongoose');

const inscriptionSchema = new mongoose.Schema({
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
    statut: {
        type: String,
        enum: ['active', 'suspendue', 'terminee'],
        default: 'active'
    },
    inscritLe: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
}, { timestamps: false });

// Index unique : un étudiant ne peut s'inscrire qu'une fois par cours
inscriptionSchema.index({ etudiant_id: 1, cours_id: 1 }, { unique: true });

module.exports = mongoose.model('Inscription', inscriptionSchema);
