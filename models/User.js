const mongoose = require('mongoose');

const baseOptions = {
  discriminatorKey: 'role', 
  collection: 'users',
  timestamps: true
};

// Schéma de base (Commun à tous)
const UserSchema = new mongoose.Schema({
  nom: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  mot_de_passe: { type: String, required: true },
}, baseOptions);

const User = mongoose.model('User', UserSchema);

// 1. Rôle Étudiant
const Student = User.discriminator('Étudiant', new mongoose.Schema({
  progression_globale: { type: Number, default: 0 },
  profil_ia: { type: Object, default: {} }
}));

// 2. Rôle Enseignant
const Teacher = User.discriminator('Enseignant', new mongoose.Schema({
  specialite: { type: String, required: true },
  biographie: { type: String }
}));

// 3. Rôle Admin (Souvent sans champs spécifiques, mais gère tout)
const Admin = User.discriminator('Admin', new mongoose.Schema({
  permissions_globales: { type: Boolean, default: true }
}));

module.exports = { User, Student, Teacher, Admin };