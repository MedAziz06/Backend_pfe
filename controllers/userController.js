const { User, Student, Teacher, Admin } = require("../models/User");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const Progression = require('../models/Progression');
const AIPerformance = require('../models/AIPerformance');
const { sendOtpEmail, sendResetPasswordEmail } = require('../services/emailService');

// --- Génération OTP 6 chiffres ---
const generateOtp = () => Math.floor(100000 + Math.random() * 900000).toString();

// --- Génération Token JWT ---
const generateToken = (id) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET non défini dans les variables d'environnement");
  }
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });
};

// --- 1. INSCRIPTION (REGISTER) avec IMAGE / CV ---
exports.register = async (req, res) => {
  // 1. On récupère TOUS les champs possibles du body
  const { nom_complet, email, mot_de_passe, role, specialite, biographie } = req.body;

  try {
    const userExiste = await User.findOne({ email });
    if (userExiste) return res.status(400).json({ message: "Utilisateur déjà existant" });

    // Chemin du fichier uploadé (image OU cv selon le champ)
    const uploadedFilePath = req.file ? `/uploads/${req.file.filename}` : null;

    // Pour un enseignant, le CV est obligatoire
    if (role === 'Enseignant' && !uploadedFilePath) {
      return res.status(400).json({ message: "Le CV (PDF) est obligatoire pour les enseignants." });
    }

    // 2. On prépare les données de base
    const userData = {
      nom_complet,
      email,
      mot_de_passe,
      role,
      // Si c'est un enseignant, on stocke le fichier comme CV ; sinon comme image de profil
      image: role !== 'Enseignant' ? uploadedFilePath : null,
      cvPath: role === 'Enseignant' ? uploadedFilePath : null,
      specialite: role === 'Enseignant' ? specialite : undefined,
      biographie: role === 'Enseignant' ? biographie : undefined,
    };

    let newUser;
    if (role === 'Enseignant') {
      // Le discriminator Teacher a status: 'pending' par défaut
      newUser = new Teacher(userData);
    } else if (role === 'Admin') {
      newUser = new Admin({ ...userData, status: 'approved' });
    } else {
      // Les étudiants sont approuvés immédiatement
      newUser = new Student({ ...userData, status: 'approved' });
    }

    // --- Générer et envoyer l'OTP ---
    const otpCode = generateOtp();
    const otpHash = crypto.createHash('sha256').update(otpCode).digest('hex');
    newUser.otp = otpHash;
    newUser.otpExpires = new Date(Date.now() + 15 * 60 * 1000); // +15 min
    newUser.isVerified = false;

    await newUser.save();

    try {
      await sendOtpEmail(newUser.email, otpCode);
    } catch (mailErr) {
      console.error('Erreur envoi OTP:', mailErr.message);
      // On ne bloque pas l'inscription si l'email échoue
    }

    return res.status(201).json({
      message: "Un code de vérification a été envoyé à votre adresse e-mail.",
      email: newUser.email,
      role: newUser.role,
    });

  } catch (error) {
    console.error("Erreur Register détaillée:", error);
    return res.status(500).json({ message: error.message });
  }
};

// --- 1b. VÉRIFICATION E-MAIL (OTP) ---
exports.verifyEmail = async (req, res) => {
  console.log("Verify Email Request Body:", req.body);
  
  const email = req.body.email;
  const rawCode = req.body.code || req.body.otp;
  const otp = rawCode ? String(rawCode) : undefined;

  if (!email || !otp) {
    return res.status(400).json({ message: "Email et code OTP requis." });
  }

  try {
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "Utilisateur introuvable." });

    if (user.isVerified) {
      return res.status(400).json({ message: "Cet e-mail est déjà vérifié." });
    }

    // Vérifier expiration
    if (!user.otpExpires || user.otpExpires < new Date()) {
      return res.status(400).json({ message: "Le code OTP a expiré. Veuillez en demander un nouveau." });
    }

    // Vérifier le hash
    const otpHash = crypto.createHash('sha256').update(otp).digest('hex');
    if (otpHash !== user.otp) {
      return res.status(400).json({ message: "Code OTP incorrect." });
    }

    // Marquer comme vérifié
    user.isVerified = true;
    user.otp = null;
    user.otpExpires = null;
    await user.save();

    const safeUser = user.toObject();
    delete safeUser.mot_de_passe;

    // Générer un token uniquement pour les étudiants (les enseignants attendent la validation admin)
    let token = null;
    if (user.role === 'Étudiant') {
      token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    }

    return res.status(200).json({
      message: user.role === 'Étudiant'
        ? "Compte vérifié ! Bienvenue."
        : "E-mail vérifié. Votre candidature est maintenant en attente de validation par l'administration.",
      role: user.role,
      status: user.status,
      token,  // null pour les enseignants
      user: safeUser
    });

  } catch (error) {
    console.error('Erreur verifyEmail:', error);
    return res.status(500).json({ message: error.message });
  }
};

// --- 1c. RENVOYER L'OTP ---
exports.resendOtp = async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ message: "Email requis." });

  try {
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "Utilisateur introuvable." });
    if (user.isVerified) return res.status(400).json({ message: "Cet e-mail est déjà vérifié." });

    const otpCode = generateOtp();
    const otpHash = crypto.createHash('sha256').update(otpCode).digest('hex');
    user.otp = otpHash;
    user.otpExpires = new Date(Date.now() + 15 * 60 * 1000); // +15 min
    await user.save();

    await sendOtpEmail(user.email, otpCode);

    return res.status(200).json({ message: "Un nouveau code a été envoyé à votre adresse e-mail." });
  } catch (error) {
    console.error('Erreur resendOtp:', error);
    return res.status(500).json({ message: error.message });
  }
};

// --- 2. CONNEXION (LOGIN) ---
exports.login = async (req, res) => {
  const { email, mot_de_passe } = req.body;

  try {
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: "Email ou mot de passe incorrect" });
    }

    // Comparaison sécurisée avec Bcrypt
    const isMatch = await bcrypt.compare(mot_de_passe, user.mot_de_passe);
    if (!isMatch) {
      return res.status(401).json({ message: "Email ou mot de passe incorrect" });
    }

    // --- VÉRIFICATION E-MAIL AVANT CONNEXION ---
    const estEtudiantOuEnseignant = ['étudiant', 'etudiant', 'enseignant', 'student', 'teacher'].includes(user.role?.toLowerCase());
    
    if (!user.isVerified && estEtudiantOuEnseignant) {
      return res.status(401).json({
        message: "Veuillez vérifier votre adresse e-mail avant de vous connecter.",
        needsVerification: true,
        email: user.email
      });
    }

    // --- VÉRIFICATION DU STATUT POUR LES ENSEIGNANTS ---
    if (user.role === 'Enseignant') {
      if (user.status === 'pending') {
        return res.status(403).json({
          message: "Votre demande est en cours de traitement.",
          status: 'pending'
        });
      }
      if (user.status === 'rejected') {
        return res.status(403).json({
          message: "Votre demande a été refusée par l'administration.",
          status: 'rejected'
        });
      }
      // Si status !== 'approved', on bloque aussi par précaution
      if (user.status !== 'approved') {
        return res.status(403).json({
          message: "Accès non autorisé.",
          status: user.status
        });
      }
    }
    // ---------------------------------------------------

    // Si c'est bon, on génère un token JWT
    const token = generateToken(user._id);

    // Ne pas renvoyer le mot de passe
    const safeUser = user.toObject();
    delete safeUser.mot_de_passe;

    res.json({ message: "Bienvenue !", user: safeUser, token });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// --- MOT DE PASSE OUBLIÉ ---
exports.forgotPassword = async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ message: "Veuillez fournir une adresse e-mail." });

  try {
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "Aucun utilisateur trouvé avec cet e-mail." });

    // Générer un token unique
    const resetToken = crypto.randomBytes(20).toString("hex");

    // Hacher le token pour la BDD
    const hash = crypto.createHash("sha256").update(resetToken).digest("hex");

    user.resetPasswordToken = hash;
    user.resetPasswordExpires = Date.now() + 3600000; // Valide 1 heure
    await user.save({ validateBeforeSave: false });

    // Lien de réinitialisation vers le frontend
    const resetUrl = `http://localhost:5173/reset-password/${resetToken}`;

    try {
      await sendResetPasswordEmail(user.email, resetUrl);
      return res.status(200).json({ message: "Un e-mail de réinitialisation a été envoyé." });
    } catch (err) {
      user.resetPasswordToken = undefined;
      user.resetPasswordExpires = undefined;
      await user.save({ validateBeforeSave: false });
      console.error("Erreur envoi email réinitialisation : ", err);
      return res.status(500).json({ message: "Erreur lors de l'envoi de l'e-mail." });
    }
  } catch (error) {
    console.error("Erreur forgotPassword : ", error);
    return res.status(500).json({ message: error.message });
  }
};

// --- RÉINITIALISATION DU MOT DE PASSE ---
exports.resetPassword = async (req, res) => {
  const { token } = req.params;
  const { mot_de_passe } = req.body;

  if (!mot_de_passe) {
    return res.status(400).json({ message: "Veuillez fournir un nouveau mot de passe." });
  }

  // Reformer le hash
  const hash = crypto.createHash("sha256").update(token).digest("hex");

  try {
    const user = await User.findOne({
      resetPasswordToken: hash,
      resetPasswordExpires: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({ message: "Le jeton est invalide ou a expiré." });
    }

    // Le pre('save') middleware va hacher ce mot de passe
    user.mot_de_passe = mot_de_passe;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    return res.status(200).json({ message: "Mot de passe réinitialisé avec succès." });
  } catch (error) {
    console.error("Erreur resetPassword : ", error);
    return res.status(500).json({ message: error.message });
  }
};

// --- 3. LISTER UTILISATEURS (Avec Pagination) ---
exports.listerUtilisateurs = async (req, res) => {
  try {
    // 1. Récupérer les paramètres 'page' et 'limit' depuis l'URL
    // Si l'utilisateur ne précise rien, on met la page 1 et 10 éléments par page par défaut.
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    // 2. Calculer combien d'éléments on doit sauter (Skip)
    // Ex: Pour la page 2 avec une limite de 10, on saute les 10 premiers (2-1) * 10 = 10.
    const skip = (page - 1) * limit;

    // 3. Chercher les utilisateurs dans la BDD avec skip et limit
    const users = await User.find()
      .select("-mot_de_passe")
      .skip(skip)
      .limit(limit);

    // 4. Compter le nombre TOTAL d'utilisateurs (très important pour le Frontend)
    const totalUsers = await User.countDocuments();

    // 5. Renvoyer les données + les informations de pagination
    return res.status(200).json({
      totalUsers: totalUsers,
      totalPages: Math.ceil(totalUsers / limit),
      currentPage: page,
      utilisateurs: users
    });

  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// --- 4. AJOUTER MANUELLEMENT (Admin) ---
exports.ajouterUtilisateur = async (req, res) => {
    return exports.register(req, res);
};

// --- 5. MODIFIER & SUPPRIMER ---
exports.updateUser = async (req, res) => {
    try {
        // Si une nouvelle image est uploadée lors de la modification
        if (req.file) {
            req.body.image = `/uploads/${req.file.filename}`;
        }
        
        const updated = await User.findByIdAndUpdate(
            req.params.id, 
            req.body, 
            { new: true }
        ).select("-mot_de_passe");
        
        return res.status(200).json(updated);
    } catch (error) {
        return res.status(400).json({ error: error.message });
    }
};

exports.deleteUser = async (req, res) => {
    try {
        await User.findByIdAndDelete(req.params.id);
        return res.status(200).json({ message: "Utilisateur supprimé avec succès" });
    } catch (error) {
        return res.status(400).json({ error: error.message });
    }
};
// --- 6. UPLOAD IMAGE (Dédié) ---
exports.uploadImage = async (req, res) => {
  try {
      // 1. Vérifier si un fichier est présent
      if (!req.file) {
          return res.status(400).json({ message: "Aucun fichier n'a été téléchargé." });
      }

      // 2. Trouver l'utilisateur (via le token fourni par le middleware protect)
      const user = await User.findById(req.user.id);
      if (!user) {
          return res.status(404).json({ message: "Utilisateur non trouvé" });
      }

      // 3. Mettre à jour le chemin de l'image
      user.image = `/uploads/${req.file.filename}`;
      await user.save();

      return res.status(200).json({
          message: "Image mise à jour avec succès !",
          image: user.image
      });
  } catch (error) {
      console.error("Erreur Upload Image:", error);
      return res.status(500).json({ message: error.message });
  }
};
// --- TABLEAU DE BORD ÉTUDIANT ---
exports.getDashboard = async (req, res) => {
  try {
      const etudiant_id = req.user._id;

      // 1. Récupérer toutes les inscriptions de cet étudiant avec les détails du cours
      const enrollments = await Progression.find({ etudiant_id })
          .populate('cours_id', 'titre categorie niveau image_couverture');

      // 2. (Optionnel pour l'instant) Récupérer l'historique des tests IA
      const iaPerformances = await AIPerformance.find({ etudiant_id })
          .sort('-dateEvaluation')
          .limit(5); // Les 5 derniers tests

      res.status(200).json({
          message: "Tableau de bord récupéré avec succès.",
          statistiques: {
              totalCoursInscrits: enrollments.length,
              coursTermines: enrollments.filter(e => e.progression === 100).length
          },
          mesCours: enrollments,
          historiqueIA: iaPerformances
      });
  } catch (error) {
      res.status(500).json({ message: "Erreur lors du chargement du tableau de bord.", error: error.message });
  }
};

// --- OBTENIR LE PROFIL ---
exports.getProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select("-mot_de_passe");
        if (!user) return res.status(404).json({ message: "Utilisateur introuvable" });
        
        res.json({
            id: user._id,
            nom: user.nom_complet,
            email: user.email,
            role: user.role,
            specialite: user.specialite,
            specialites_sup: user.specialites_sup || [],
            diplomes: user.diplomes || [],
            bio: user.biographie,
            photo_profil: user.image
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// --- METTRE A JOUR LE PROFIL ---
exports.updateProfile = async (req, res) => {
    try {
        const { nom, email, specialite, bio, specialites_sup, diplomes } = req.body;
        
        const updateData = {};
        if (nom) updateData.nom_complet = nom;
        if (email) updateData.email = email;
        if (specialite !== undefined) updateData.specialite = specialite;
        if (bio !== undefined) updateData.biographie = bio;
        
        if (specialites_sup !== undefined) {
            try { updateData.specialites_sup = typeof specialites_sup === 'string' ? JSON.parse(specialites_sup) : specialites_sup; } catch(e) {}
        }
        if (diplomes !== undefined) {
            try { updateData.diplomes = typeof diplomes === 'string' ? JSON.parse(diplomes) : diplomes; } catch(e) {}
        }
        
        if (req.file) {
            updateData.image = `/uploads/${req.file.filename}`;
        }
        
        const updatedUser = await User.findByIdAndUpdate(
            req.user.id,
            updateData,
            { new: true }
        ).select("-mot_de_passe");
        
        if (!updatedUser) return res.status(404).json({ message: "Utilisateur introuvable" });
        
        res.json({
            message: "Profil mis à jour avec succès",
            user: {
                id: updatedUser._id,
                nom: updatedUser.nom_complet,
                email: updatedUser.email,
                role: updatedUser.role,
                specialite: updatedUser.specialite,
                specialites_sup: updatedUser.specialites_sup || [],
                diplomes: updatedUser.diplomes || [],
                bio: updatedUser.biographie,
                photo_profil: updatedUser.image
            }
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// --- OBTENIR LE PROFIL PUBLIC D'UN ENSEIGNANT ---
exports.getTeacherProfile = async (req, res) => {
    try {
        const user = await User.findById(req.params.id)
            .select("nom_complet email specialite specialites_sup diplomes biographie image role");
        if (!user) return res.status(404).json({ message: "Utilisateur introuvable" });
        if (user.role !== 'Enseignant') return res.status(400).json({ message: "Cet utilisateur n'est pas un enseignant" });

        res.json({
            id: user._id,
            nom: user.nom_complet,
            email: user.email,
            role: user.role,
            specialite: user.specialite,
            specialites_sup: user.specialites_sup || [],
            diplomes: user.diplomes || [],
            bio: user.biographie,
            photo_profil: user.image
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};