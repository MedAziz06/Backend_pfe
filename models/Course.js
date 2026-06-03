const mongoose = require('mongoose');

const courseSchema = new mongoose.Schema({
    titre: { type: String, required: true },
    description: { type: String, required: true },
    niveau: { type: String, required: true }, // ex: Débutant, Avancé [cite: 39]
    categorie: { type: String, required: true }, // ex: Arabe, Coran [cite: 39]
    langue: { type: String, enum: ['Français', 'Anglais', 'Arabe'], default: 'Français' },
    imageCours: { type: String }, // chemin de l'image de couverture
    prix: { type: Number, default: 0 },
    duree: { type: String },
    dureeTotale: { type: Number, default: 0 },
    nbLecons: { type: Number, default: 0 },
    participants: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    objectifs: [{ type: String, default: [] }],
    prerequis: [{ type: String, default: [] }],
    rating: { type: Number, default: 0 },
    nbAvis: { type: Number, default: 0 },
    avis: [{
        etudiant_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        note: { type: Number, required: true },
        commentaire: { type: String },
        date: { type: Date, default: Date.now }
    }],
    modules: [{
        titre: { type: String, required: true },
        duree: { type: Number },
        lecons: [{
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Lesson'
        }]
    }],
    status: { type: String, enum: ['brouillon', 'publié', 'pending', 'approved', 'rejected'], default: 'brouillon' },
    remarques: [{
        texte: { type: String, required: true },
        date: { type: Date, default: Date.now },
        lu: { type: Boolean, default: false }
    }],
    // Référence vers l'enseignant (Utilisateur avec rôle Enseignant) [cite: 39]
    enseignant_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User', 
        required: true 
    },
    dateCreation: { type: Date, default: Date.now }
}, { timestamps: true });

module.exports = mongoose.model('Course', courseSchema);