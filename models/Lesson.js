const mongoose = require('mongoose');

const lessonSchema = new mongoose.Schema({
    cours_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Course', 
        required: true 
    },
    titre: { type: String, required: true },
    typeContenu: { type: String, enum: ['Vidéo', 'Audio', 'PDF', 'Multiple'], default: 'Multiple' },
    urlMedia: { type: String }, // Lien principal (compatibilité)
    videos: [{
        url: { type: String },
        titre: { type: String },
        duree: { type: Number, default: 0 }
    }], // plusieurs vidéos possibles
    pdfPath: { type: String },
    audioPath: { type: String },
    ordre: { type: Number, required: true } // Position dans le cours
}, { timestamps: true });

module.exports = mongoose.model('Lesson', lessonSchema);