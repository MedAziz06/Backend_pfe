const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const Course = require('../models/Course');
const Inscription = require('../models/Inscription');
const Progression = require('../models/Progression');
const mongoose = require('mongoose');
const nodemailer = require('nodemailer');
const { User } = require('../models/User');
const { clientUrl } = require('../config/appUrls');

// ── Transporter email ────────────────────────────────────────────────────────
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

const sendPaymentConfirmationEmail = async (toEmail, studentName, courseTitle, amount, paymentId) => {
    try {
        await transporter.sendMail({
            from: `"Safoua Academy" <${process.env.EMAIL_USER}>`,
            to: toEmail,
            subject: `✅ Confirmation de paiement — ${courseTitle}`,
            html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #f9fafb; padding: 20px; border-radius: 12px;">
              <div style="background: linear-gradient(135deg, #059669, #0d9488); padding: 30px; border-radius: 10px; text-align: center; margin-bottom: 24px;">
                <h1 style="color: white; margin: 0; font-size: 24px;">🎉 Paiement confirmé !</h1>
                <p style="color: #d1fae5; margin: 8px 0 0;">Safoua Academy</p>
              </div>

              <div style="background: white; padding: 24px; border-radius: 10px; border: 1px solid #e5e7eb;">
                <p style="color: #374151; font-size: 16px;">Bonjour <strong>${studentName}</strong>,</p>
                <p style="color: #374151;">Votre paiement a été traité avec succès. Vous êtes maintenant inscrit au cours :</p>

                <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 16px; margin: 20px 0;">
                  <p style="margin: 0; font-size: 18px; font-weight: bold; color: #065f46;">📚 ${courseTitle}</p>
                  <p style="margin: 8px 0 0; color: #059669; font-weight: bold; font-size: 20px;">${amount} €</p>
                </div>

                <div style="background: #f9fafb; border-radius: 8px; padding: 12px; margin-top: 16px;">
                  <p style="margin: 0; font-size: 12px; color: #9ca3af;">ID Transaction : <code>${paymentId}</code></p>
                </div>

                <p style="color: #374151; margin-top: 20px;">Vous pouvez commencer votre apprentissage dès maintenant en vous connectant à votre espace étudiant.</p>

                <div style="text-align: center; margin-top: 24px;">
                  <a href="${clientUrl('/catalogue')}" style="background: #059669; color: white; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">
                    Accéder à mon cours →
                  </a>
                </div>
              </div>

              <p style="text-align: center; color: #9ca3af; font-size: 12px; margin-top: 20px;">
                Safoua Academy — Tous droits réservés
              </p>
            </div>
            `
        });
    } catch (err) {
        console.error('⚠️ Erreur envoi email:', err.message);
        // Ne pas bloquer le flux si l'email échoue
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Créer un PaymentIntent Stripe pour un cours payant
// @route  POST /api/payment/create-payment-intent
// @body   { cours_id }
// @access Private (Étudiant)
// ─────────────────────────────────────────────────────────────────────────────
exports.createPaymentIntent = async (req, res) => {
    try {
        const { cours_id } = req.body;
        const etudiant_id = req.user._id;

        if (!cours_id || !mongoose.Types.ObjectId.isValid(cours_id)) {
            return res.status(400).json({ message: 'cours_id invalide.' });
        }

        const course = await Course.findById(cours_id);
        if (!course) {
            return res.status(404).json({ message: 'Cours introuvable.' });
        }

        if (!course.prix || course.prix <= 0) {
            return res.status(400).json({ message: 'Ce cours est gratuit, pas besoin de paiement.' });
        }

        // Vérifier si déjà inscrit
        const existing = await Inscription.findOne({ etudiant_id, cours_id });
        if (existing) {
            return res.status(400).json({ message: 'Vous êtes déjà inscrit à ce cours.' });
        }

        // Convertir en centimes (Stripe utilise les centimes)
        const amountInCents = Math.round(course.prix * 100);

        const paymentIntent = await stripe.paymentIntents.create({
            amount: amountInCents,
            currency: 'eur',
            metadata: {
                cours_id: cours_id.toString(),
                etudiant_id: etudiant_id.toString(),
                course_title: course.titre
            },
            description: `Inscription au cours: ${course.titre}`
        });

        return res.status(200).json({
            clientSecret: paymentIntent.client_secret,
            amount: course.prix,
            courseTitre: course.titre
        });

    } catch (error) {
        console.error('Erreur createPaymentIntent:', error);
        return res.status(500).json({ message: 'Erreur serveur.', error: error.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Confirmer le paiement et inscrire l'étudiant
// @route  POST /api/payment/confirm-and-enroll
// @body   { cours_id, payment_intent_id }
// @access Private (Étudiant)
// ─────────────────────────────────────────────────────────────────────────────
exports.confirmPaymentAndEnroll = async (req, res) => {
    try {
        const { cours_id, payment_intent_id } = req.body;
        const etudiant_id = req.user._id;

        if (!cours_id || !payment_intent_id) {
            return res.status(400).json({ message: 'cours_id et payment_intent_id sont obligatoires.' });
        }

        // Vérifier le paiement côté Stripe
        const paymentIntent = await stripe.paymentIntents.retrieve(payment_intent_id);

        if (paymentIntent.status !== 'succeeded') {
            return res.status(400).json({
                message: `Paiement non confirmé. Statut: ${paymentIntent.status}`
            });
        }

        // Vérifier que le cours correspond
        if (paymentIntent.metadata.cours_id !== cours_id.toString()) {
            return res.status(400).json({ message: 'Incohérence entre le cours et le paiement.' });
        }

        // Créer l'inscription
        try {
            await Inscription.create({
                etudiant_id,
                cours_id,
                statut: 'active',
                inscritLe: new Date(),
                updatedAt: new Date()
            });
        } catch (err) {
            if (err.code === 11000) {
                return res.status(400).json({ message: 'Vous êtes déjà inscrit à ce cours.' });
            }
            throw err;
        }

        // Ajouter dans les participants du cours
        await Course.findByIdAndUpdate(cours_id, {
            $addToSet: { participants: etudiant_id }
        });

        // Créer un document Progression vide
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

        // ── Envoyer email de confirmation ──
        try {
            const student = await User.findById(etudiant_id).select('email nom_complet firstName lastName');
            const course = await Course.findById(cours_id).select('titre prix');
            if (student && course) {
                const studentName = student.nom_complet || `${student.firstName || ''} ${student.lastName || ''}`.trim() || 'Étudiant';
                await sendPaymentConfirmationEmail(
                    student.email,
                    studentName,
                    course.titre,
                    (paymentIntent.amount / 100).toFixed(2),
                    payment_intent_id
                );
            }
        } catch (emailErr) {
            console.error('Email non envoyé (non bloquant):', emailErr.message);
        }

        return res.status(201).json({
            message: 'Paiement confirmé et inscription réussie !',
            payment_intent_id,
            cours_id
        });

    } catch (error) {
        console.error('Erreur confirmPaymentAndEnroll:', error);
        return res.status(500).json({ message: 'Erreur serveur.', error: error.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Historique des paiements Stripe (Admin)
// @route  GET /api/payment/history
// @access Private (Admin)
// ─────────────────────────────────────────────────────────────────────────────
exports.getPaymentHistory = async (req, res) => {
    try {
        // Récupérer les 100 derniers PaymentIntents depuis Stripe
        const paymentIntents = await stripe.paymentIntents.list({ limit: 100 });

        const payments = paymentIntents.data.map(pi => ({
            id: pi.id,
            etudiant: pi.metadata?.etudiant_id || 'Inconnu',
            cours: pi.metadata?.course_title || 'Cours inconnu',
            montant: pi.amount / 100,
            devise: pi.currency.toUpperCase(),
            methode: 'Carte bancaire',
            statut: pi.status === 'succeeded' ? 'Payé'
                   : pi.status === 'processing' ? 'En attente'
                   : pi.status === 'canceled' ? 'Annulé'
                   : pi.status,
            date: new Date(pi.created * 1000).toLocaleDateString('fr-FR', {
                day: '2-digit', month: 'short', year: 'numeric',
                hour: '2-digit', minute: '2-digit'
            }),
            createdAt: pi.created
        }));

        // Enrichir avec les emails des étudiants
        const etudiantIds = [...new Set(payments.map(p => p.etudiant).filter(id => mongoose.Types.ObjectId.isValid(id)))];
        const users = await User.find({ _id: { $in: etudiantIds } }).select('_id nom_complet firstName lastName email').lean();
        const usersMap = {};
        users.forEach(u => { usersMap[u._id.toString()] = u; });

        const enriched = payments.map(p => {
            const user = usersMap[p.etudiant];
            return {
                ...p,
                etudiant: user ? (user.nom_complet || `${user.firstName || ''} ${user.lastName || ''}`.trim()) : p.etudiant,
                email: user?.email || ''
            };
        });

        const totalRevenu = enriched.filter(p => p.statut === 'Payé').reduce((s, p) => s + p.montant, 0);
        const enAttente = enriched.filter(p => p.statut === 'En attente').length;

        return res.status(200).json({
            total: enriched.length,
            totalRevenu: totalRevenu.toFixed(2),
            enAttente,
            payments: enriched
        });

    } catch (error) {
        console.error('Erreur getPaymentHistory:', error);
        return res.status(500).json({ message: 'Erreur serveur.', error: error.message });
    }
};
