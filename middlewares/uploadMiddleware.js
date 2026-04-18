const multer = require("multer");
const path = require("path");

// 1. Configuration du stockage
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    // Tous les fichiers iront dans 'uploads/'
    // Assure-toi que ce dossier existe à la racine
    cb(null, "uploads/");
  },
  filename: function (req, file, cb) {
    // Nom unique : timestamp-nombreAleatoire.extension
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + "-" + uniqueSuffix + path.extname(file.originalname));
  }
});

// 2. Filtrage des fichiers (Images, PDF, Audio, Vidéo)
const fileFilter = (req, file, cb) => {
  // Ajout des formats PDF, MP3 (audio) et MP4 (vidéo)
  const allowedTypes = /jpeg|jpg|png|webp|pdf|mp3|mp4|mpeg/;
  
  const mimetype = allowedTypes.test(file.mimetype);
  const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());

  if (mimetype && extname) {
    return cb(null, true);
  } else {
    cb(new Error("Format non supporté ! (Seuls les Images, PDF, MP3 et MP4 sont autorisés)"), false);
  }
};

// 3. Initialisation de Multer
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    // Augmentation de la limite à 100 Mo pour supporter les vidéos de cours
    fileSize: 100 * 1024 * 1024 
  }
});

// Export direct de l'instance Multer
// Permet d'utiliser: const upload = require('../middlewares/uploadMiddleware');
module.exports = upload;