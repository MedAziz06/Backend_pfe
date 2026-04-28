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
  // Liste blanche explicite des MIME types autorisés
  const allowedMimeTypes = [
    // Images
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/gif",
    // PDF
    "application/pdf",
    // Audio
    "audio/mpeg",       // MP3
    "audio/mp3",
    "audio/wav",
    "audio/ogg",
    // Vidéo
    "video/mp4",
    "video/mpeg",
    "video/ogg",
    "video/webm",
    "video/quicktime",
  ];

  // Liste blanche des extensions autorisées
  const allowedExtensions = [
    ".jpeg", ".jpg", ".png", ".webp", ".gif",
    ".pdf",
    ".mp3", ".wav", ".ogg",
    ".mp4", ".mpeg", ".mpg", ".webm", ".mov",
  ];

  const ext = path.extname(file.originalname).toLowerCase();
  const isMimeAllowed = allowedMimeTypes.includes(file.mimetype);
  const isExtAllowed = allowedExtensions.includes(ext);

  if (isMimeAllowed && isExtAllowed) {
    return cb(null, true);
  } else {
    cb(
      new Error(
        `Format non supporté ! (Seuls les Images, PDF, MP3 et MP4 sont autorisés). Reçu: mimetype="${file.mimetype}", extension="${ext}"`
      ),
      false
    );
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