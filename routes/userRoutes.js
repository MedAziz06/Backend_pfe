const express = require('express');
const router = express.Router();
const multer = require('multer'); // ✅ INDISPENSABLE pour gérer les erreurs Multer
const userController = require('../controllers/userController');
const { protect, authorizeRoles } = require("../middlewares/authMiddleware");
const upload = require("../middlewares/uploadMiddleware");
router.get('/dashboard', protect, authorizeRoles('Étudiant'), userController.getDashboard);

// Profil
router.get('/profile', protect, userController.getProfile);
router.put('/profile', protect, upload.single('image'), userController.updateProfile);

// --- 🔓 ROUTES PUBLIQUES ---

router.get('/teacher/:id', userController.getTeacherProfile);

// Inscription : accepte soit une image (étudiant) soit un CV PDF (enseignant)
// Le champ s'appelle "cv" pour correspondre au FormData du frontend
router.post("/register", (req, res, next) => {
    upload.single("cv")(req, res, (err) => {
        if (err instanceof multer.MulterError) {
            if (err.code === "LIMIT_FILE_SIZE") {
                return res.status(400).json({ message: "Le fichier est trop volumineux (max 100Mo)" });
            }
            return res.status(400).json({ message: err.message });
        } else if (err) {
            return res.status(400).json({ message: err.message });
        }
        userController.register(req, res);
    });
});

router.post("/login", userController.login);

// --- ROUTES GOOGLE ---
// router.post("/google", userController.googleAuth);
// router.post("/google-signup", (req, res, next) => {
//     upload.single("cv")(req, res, (err) => {
//         if (err instanceof multer.MulterError) {
//             if (err.code === "LIMIT_FILE_SIZE") {
//                 return res.status(400).json({ message: "Le fichier est trop volumineux (max 100Mo)" });
//             }
//             return res.status(400).json({ message: err.message });
//         } else if (err) {
//             return res.status(400).json({ message: err.message });
//         }
//         userController.googleSignup(req, res);
//     });
// });
// router.post("/verify-email", userController.verifyEmail);
// router.post("/resend-otp", userController.resendOtp);
router.post("/forgot-password", userController.forgotPassword);
router.post("/reset-password/:token", userController.resetPassword);

// --- 🔒 ROUTES PROTÉGÉES ---

// Lister les utilisateurs (Admin seulement)
router.get(
    "/", 
    protect, 
    authorizeRoles("Admin"), 
    userController.listerUtilisateurs 
);

// Ajouter un utilisateur (Admin) - On ajoute l'upload ici aussi !
router.post(
    "/ajouter",
    protect,
    authorizeRoles("Admin"),
    upload.single("image"), // ✅ Permet à l'admin d'ajouter une photo
    userController.ajouterUtilisateur
);

// Route professionnelle : Changer uniquement l'image
router.put(
    "/upload-image",
    protect,
    upload.single("image"),
    userController.uploadImage
);

// Modifier un utilisateur (Infos + Image possible)
router.put(
    "/:id", 
    protect, 
    upload.single("image"), // ✅ Permet de modifier la photo
    userController.updateUser
);

// Supprimer
router.delete(
    "/:id", 
    protect, 
    authorizeRoles("Admin"), 
    userController.deleteUser
);

module.exports = router;