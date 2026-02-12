const { User, Student, Teacher, Admin } = require('../models/User');

// --- 1. CRÉER UN UTILISATEUR (CREATE) ---
exports.createUser = async (req, res) => {
  try {
    const { role } = req.body;
    let newUser;

    switch (role) {
      case 'Admin':
        // Sécurité : Vérifier s'il existe déjà un admin
        const adminExists = await Admin.findOne();
        if (adminExists) return res.status(400).json({ error: "Un administrateur existe déjà." });
        newUser = new Admin(req.body);
        break;
      case 'Enseignant':
        newUser = new Teacher(req.body);
        break;
      case 'Étudiant':
        newUser = new Student(req.body);
        break;
      default:
        return res.status(400).json({ error: "Rôle invalide (doit être Admin, Enseignant ou Étudiant)." });
    }

    await newUser.save();
    res.status(201).json({ 
      message: `Utilisateur (${role}) créé avec succès`, 
      user: newUser 
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// --- 2. LIRE TOUS LES UTILISATEURS (READ ALL) ---
exports.getAllUsers = async (req, res) => {
  try {
    const users = await User.find();
    res.status(200).json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// --- 3. LIRE UN UTILISATEUR PAR ID (READ ONE) ---
exports.getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: "Utilisateur non trouvé" });
    res.status(200).json(user);
  } catch (err) {
    res.status(400).json({ error: "ID invalide ou erreur serveur" });
  }
};

// --- 4. MODIFIER UN UTILISATEUR (UPDATE) ---
exports.updateUser = async (req, res) => {
  try {
    // On utilise { new: true } pour renvoyer l'objet modifié plutôt que l'ancien
    // runValidators: true permet de vérifier les règles du modèle Mongoose
    const updatedUser = await User.findByIdAndUpdate(
      req.params.id, 
      req.body, 
      { new: true, runValidators: true }
    );

    if (!updatedUser) {
      return res.status(404).json({ error: "Utilisateur non trouvé" });
    }

    res.status(200).json({ 
      message: "Utilisateur mis à jour", 
      user: updatedUser 
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// --- 5. SUPPRIMER UN UTILISATEUR (DELETE) ---
exports.deleteUser = async (req, res) => {
  try {
    const deletedUser = await User.findByIdAndDelete(req.params.id);
    
    if (!deletedUser) {
      return res.status(404).json({ error: "Utilisateur non trouvé" });
    }

    res.status(200).json({ message: "Utilisateur supprimé avec succès" });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};