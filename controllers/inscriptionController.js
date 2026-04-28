const Inscription = require('../models/Inscription');
const Course = require('../models/Course');
const Progression = require('../models/Progression');
const mongoose = require('mongoose');

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Inscrire un étudiant à un cours
// @route  POST /api/inscriptions
// @access Private (Étudiant)
// ─────────────────────────────────────────────────────────────────────────────
exports.inscrire = async (req, res) => {
    try {
        const { cours_id } = req.body;
        const etudiant_id = req.user._id;

        if (!cours_id) {
            return res.status(400).json({ message: 'cours_id est obligatoire.' });
        }
        if (!mongoose.Types.ObjectId.isValid(cours_id)) {
            return res.status(400).json({ message: 'cours_id invalide.' });
        }

        // Vérifier que le cours existe
        const course = await Course.findById(cours_id);
        if (!course) {
            return res.status(404).json({ message: 'Cours introuvable.' });
        }

        // Créer l'inscription (l'index unique lève une erreur si déjà inscrit)
        const inscription = await Inscription.create({
            etudiant_id,
            cours_id,
            statut: 'active',
            inscritLe: new Date(),
            updatedAt: new Date()
        });

        // Mettre à jour le cours pour inclure l'étudiant dans participants
        await Course.findByIdAndUpdate(cours_id, {
            $addToSet: { participants: etudiant_id }
        });

        // Créer aussi un document Progression vide au moment de l'inscription
        await Progression.findOneAndUpdate(
            { etudiant_id, cours_id },
            {
                $setOnInsert: {
                    etudiant_id,
                    cours_id,
                    progression: 0,
                    lessonsProgress: [],
                    quizResults: []
                }
            },
            { upsert: true, new: true }
        );

        console.log('✅ INSCRIPTION créée:', inscription._id, '| etudiant:', etudiant_id, '| cours:', cours_id);

        return res.status(201).json({
            message: 'Inscription réussie !',
            inscription
        });

    } catch (error) {
        // Erreur d'index unique MongoDB (duplicate key)
        if (error.code === 11000) {
            return res.status(400).json({ message: 'Vous êtes déjà inscrit à ce cours.' });
        }
        console.error('Erreur inscrire:', error);
        return res.status(500).json({ message: 'Erreur serveur.', error: error.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Tous les cours de l'étudiant connecté
// @route  GET /api/inscriptions/me
// @access Private (Étudiant)
// ─────────────────────────────────────────────────────────────────────────────
exports.getMesInscriptions = async (req, res) => {
    try {
        const etudiant_id = req.user._id;

        const rawInscriptions = await Inscription.find({ etudiant_id })
            .populate({ path: 'cours_id', model: 'Course', select: 'titre description image prix' })
            .sort({ inscritLe: -1 })
            .lean();

        // ── DÉDUPLICATION (Sécurité) ──
        const seen = new Map();
        for (const ins of rawInscriptions) {
            if (!ins.cours_id) continue;
            const courseIdStr = ins.cours_id._id ? ins.cours_id._id.toString() : ins.cours_id.toString();
            if (!seen.has(courseIdStr)) {
                seen.set(courseIdStr, ins);
            }
        }
        const inscriptions = Array.from(seen.values());

        return res.status(200).json({ inscriptions });

    } catch (error) {
        console.error('Erreur getMesInscriptions:', error);
        return res.status(500).json({ message: 'Erreur serveur.', error: error.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Détail d'une inscription
// @route  GET /api/inscriptions/:id
// @access Private
// ─────────────────────────────────────────────────────────────────────────────
exports.getInscription = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user._id;
        const isAdmin = req.user.role === 'Admin';

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: 'ID invalide.' });
        }

        const inscription = await Inscription.findById(id)
            .populate({ path: 'cours_id', model: 'Course', select: 'titre description image' })
            .populate({ path: 'etudiant_id', model: 'User', select: 'nom_complet email' })
            .lean();

        if (!inscription) {
            return res.status(404).json({ message: 'Inscription introuvable.' });
        }

        // Un étudiant ne peut voir que sa propre inscription, un admin peut tout voir
        if (!isAdmin && inscription.etudiant_id._id.toString() !== userId.toString()) {
            return res.status(403).json({ message: 'Accès non autorisé.' });
        }

        return res.status(200).json({ inscription });

    } catch (error) {
        console.error('Erreur getInscription:', error);
        return res.status(500).json({ message: 'Erreur serveur.', error: error.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Désinscrire (supprimer une inscription)
// @route  DELETE /api/inscriptions/:id
// @access Private (Étudiant propriétaire ou Admin)
// ─────────────────────────────────────────────────────────────────────────────
exports.desinscrire = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user._id;
        const isAdmin = req.user.role === 'Admin';

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: 'ID invalide.' });
        }

        const inscription = await Inscription.findById(id);
        if (!inscription) {
            return res.status(404).json({ message: 'Inscription introuvable.' });
        }

        // Vérification des droits
        if (!isAdmin && inscription.etudiant_id.toString() !== userId.toString()) {
            return res.status(403).json({ message: 'Accès non autorisé.' });
        }

        await Inscription.findByIdAndDelete(id);

        return res.status(200).json({ message: 'Désinscription effectuée avec succès.' });

    } catch (error) {
        console.error('Erreur desinscrire:', error);
        return res.status(500).json({ message: 'Erreur serveur.', error: error.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Toutes les inscriptions (admin uniquement)
// @route  GET /api/admin/inscriptions
// @access Private (Admin)
// ─────────────────────────────────────────────────────────────────────────────
exports.getAllInscriptions = async (req, res) => {
    try {
        const inscriptions = await Inscription.find()
            .populate({ path: 'cours_id',    model: 'Course', select: 'titre' })
            .populate({ path: 'etudiant_id', model: 'User',   select: 'nom_complet email' })
            .sort({ inscritLe: -1 })
            .lean();

        return res.status(200).json({
            total: inscriptions.length,
            inscriptions
        });

    } catch (error) {
        console.error('Erreur getAllInscriptions:', error);
        return res.status(500).json({ message: 'Erreur serveur.', error: error.message });
    }
};
