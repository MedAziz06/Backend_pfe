const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const baseOptions = {
    discriminatorKey: 'role', 
    collection: 'users',
    timestamps: true
};

const userSchema = new mongoose.Schema({
    nom_complet: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    mot_de_passe: { type: String, required: true },
    role: { type: String, required: true }, // "Étudiant" ou "Enseignant"
    specialite: { type: String }, // Optionnel pour les étudiants
    biographie: { type: String }, // Optionnel pour les étudiants
    // Chemin vers le CV PDF (obligatoire pour les enseignants)
    cvPath: { type: String, default: null },
    // Image de l'utilisateur
    image: { type: String, default: null },
    // Statut de validation du compte (géré par l'admin)
    status: {
        type: String,
        enum: ['pending', 'approved', 'rejected'],
        default: 'approved' // Par défaut 'approved' ; les enseignants seront 'pending'
    },
    // --- Vérification E-mail (OTP) ---
    isVerified: { type: Boolean, default: false },
    otp: { type: String, default: null },          // Stocké haché
    otpExpires: { type: Date, default: null },       // Expiration dans 15 min
    // --- Réinitialisation de mot de passe ---
    resetPasswordToken: { type: String, default: null },
    resetPasswordExpires: { type: Date, default: null },
    // --- Google Auth ---
    googleId: { type: String, default: null }
  }, baseOptions);

// --- MIDDLEWARE : Hachage du mot de passe ---
userSchema.pre("save", async function () { 
    if (!this.isModified("mot_de_passe")) return; 

    try {
        const salt = await bcrypt.genSalt(10);
        this.mot_de_passe = await bcrypt.hash(this.mot_de_passe, salt);
    } catch (error) {
        throw error; 
    }
});

// --- MÉTHODE : Comparer ---
userSchema.methods.matchPassword = async function (enteredPassword) {
    return await bcrypt.compare(enteredPassword, this.mot_de_passe);
};

const User = mongoose.model("User", userSchema);

// --- Discriminators ---
const Student = User.discriminator('Étudiant', new mongoose.Schema({
    progression: { type: Number, default: 0 }
}));

const Teacher = User.discriminator('Enseignant', new mongoose.Schema({
    specialite: { type: String },
    specialites_sup: [{ type: String }],
    diplomes: [{
        titre: String,
        etablissement: String,
        annee: String
    }],
    biographie: { type: String }, // Optionnel : utile pour un prof
    // Surcharge : les enseignants sont 'pending' par défaut jusqu'à validation admin
    status: {
        type: String,
        enum: ['pending', 'approved', 'rejected'],
        default: 'pending'
    }
}));

const Admin = User.discriminator('Admin', new mongoose.Schema({
    isSuperAdmin: { type: Boolean, default: false }
}));

module.exports = { User, Student, Teacher, Admin };