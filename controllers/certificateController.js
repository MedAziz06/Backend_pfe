const Progression = require('../models/Progression');
const Course = require('../models/Course');
const { User } = require('../models/User');
const Inscription = require('../models/Inscription');
const Lesson = require('../models/Lesson');
const mongoose = require('mongoose');
const PDFDocument = require('pdfkit');

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Génère un identifiant lisible pour un certificat : SAF-YYYY-XXXXX */
const buildCertificatId = (enrollmentId, year) => {
    const short = enrollmentId.toString().slice(-5).toUpperCase();
    return `SAF-${year}-${short}`;
};

/** Formatte une date en "15 février 2024" */
const formatDateFr = (date) =>
    new Date(date).toLocaleDateString('fr-FR', {
        day:   'numeric',
        month: 'long',
        year:  'numeric',
    });

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Liste des certificats et cours en cours de l'étudiant connecté
// @route  GET /api/certificates
// @access Private (JWT)
// ─────────────────────────────────────────────────────────────────────────────
exports.getCertificates = async (req, res) => {
    try {
        const studentId = req.user._id;

        // Récupérer les inscriptions actives de l'étudiant
        const inscriptions = await Inscription.find({ etudiant_id: studentId }).lean();
        const activeCourseIds = new Set(inscriptions.map(ins => ins.cours_id.toString()));

        const enrollments = await Progression.find({ etudiant_id: studentId })
            .populate({ path: 'cours_id', model: 'Course', select: 'titre' })
            .lean();

        // Obtenir le nombre de leçons pour chaque cours
        const courseIds = enrollments.map(e => e.cours_id?._id).filter(Boolean);
        const lessonCounts = await Lesson.aggregate([
            { $match: { cours_id: { $in: courseIds } } },
            { $group: { _id: '$cours_id', count: { $sum: 1 } } }
        ]);
        const lessonCountMap = {};
        lessonCounts.forEach(lc => {
            lessonCountMap[lc._id.toString()] = lc.count;
        });

        const certificates = [];
        const inProgress   = [];

        for (const enr of enrollments) {
            const course = enr.cours_id;
            if (!course) continue;

            const totalLessons = lessonCountMap[course._id.toString()] || 0;
            const completedLessons = (enr.lessonsProgress || []).filter(lp => lp.completee).length;
            const isReallyComplete = totalLessons > 0 && completedLessons >= totalLessons;

            let pct = enr.progression ?? 0;
            if (totalLessons > 0) {
                const sumPct = (enr.lessonsProgress || []).reduce((sum, lp) => sum + (lp.completee ? 100 : Math.min(100, Math.max(0, Number(lp.percentage) || 0))), 0);
                pct = Math.min(100, Math.round(sumPct / totalLessons));
            }

            if (isReallyComplete) {
                const deliveredAt = enr.updatedAt || enr.dateInscription;
                const year        = new Date(deliveredAt).getFullYear();

                certificates.push({
                    id:           enr._id.toString(),
                    certificatId: buildCertificatId(enr._id, year),
                    courseTitle:  course.titre,
                    academyName:  'Safoua Academy',
                    deliveredAt:  deliveredAt,
                });
            } else {
                // Seulement si l'étudiant est toujours inscrit activement à ce cours
                if (activeCourseIds.has(course._id.toString())) {
                    inProgress.push({
                        id:          enr._id.toString(),
                        courseTitle: course.titre,
                        progress:    pct,
                    });
                }
            }
        }

        return res.status(200).json({ certificates, inProgress });

    } catch (error) {
        console.error('Erreur getCertificates:', error);
        return res.status(500).json({ message: 'Erreur serveur' });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Générer et télécharger le PDF d'un certificat
// @route  GET /api/certificates/:id/download
// @access Private (JWT)
// ─────────────────────────────────────────────────────────────────────────────
exports.downloadCertificate = async (req, res) => {
    try {
        const studentId    = req.user._id;
        const enrollmentId = req.params.id;

        // Validation de l'ID
        if (!mongoose.Types.ObjectId.isValid(enrollmentId)) {
            return res.status(404).json({ message: 'Certificat introuvable.' });
        }

        // Récupérer l'inscription
        const enr = await Progression.findOne({
            _id:         enrollmentId,
            etudiant_id: studentId,
        }).populate({ path: 'cours_id', model: 'Course', select: 'titre' }).lean();

        if (!enr) {
            return res.status(404).json({ message: 'Certificat introuvable ou accès non autorisé.' });
        }

        const totalLessons = await Lesson.countDocuments({ cours_id: enr.cours_id._id });
        const completedLessons = (enr.lessonsProgress || []).filter(lp => lp.completee).length;
        const isReallyComplete = totalLessons > 0 && completedLessons >= totalLessons;

        if (!isReallyComplete) {
            return res.status(403).json({ message: 'Ce cours n\'est pas encore terminé.' });
        }

        // Récupérer le nom de l'étudiant
        const student = await User.findById(studentId).select('nom_complet').lean();
        const studentName = student?.nom_complet || 'Étudiant';

        const deliveredAt    = enr.updatedAt || enr.dateInscription;
        const year           = new Date(deliveredAt).getFullYear();
        const certificatId   = buildCertificatId(enr._id, year);
        const courseTitle    = enr.cours_id?.titre || 'Cours';
        const academyName    = 'Safoua Academy';

        // ── Génération du PDF ────────────────────────────────────────────────
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="certificat-${certificatId}.pdf"`
        );

        const doc = new PDFDocument({
            size:   'A4',
            layout: 'landscape',
            margin: 60,
        });

        doc.pipe(res);

        const W = doc.page.width;   // ~841
        const H = doc.page.height;  // ~595

        // ── Fond ────────────────────────────────────────────────────────────
        doc.rect(0, 0, W, H).fill('#f8fdf9');

        // ── Bordure décorative double ────────────────────────────────────────
        doc.rect(20, 20, W - 40, H - 40).lineWidth(3).stroke('#1a7a4a');
        doc.rect(28, 28, W - 56, H - 56).lineWidth(1).stroke('#16a34a');

        // ── Bandeau supérieur ────────────────────────────────────────────────
        doc.rect(0, 0, W, 90).fill('#15803d');

        // ── Nom de l'académie (header) ───────────────────────────────────────
        doc
            .fillColor('#ffffff')
            .fontSize(28)
            .font('Helvetica-Bold')
            .text(academyName, 0, 22, { align: 'center' });

        doc
            .fillColor('#bbf7d0')
            .fontSize(11)
            .font('Helvetica')
            .text('Plateforme d\'apprentissage islamique en ligne', 0, 58, { align: 'center' });

        // ── Titre principal ──────────────────────────────────────────────────
        doc
            .fillColor('#14532d')
            .fontSize(36)
            .font('Helvetica-Bold')
            .text('CERTIFICAT DE RÉUSSITE', 0, 120, { align: 'center' });

        // ── Ligne séparatrice ────────────────────────────────────────────────
        doc
            .moveTo(100, 175)
            .lineTo(W - 100, 175)
            .lineWidth(1.5)
            .stroke('#16a34a');

        // ── Corps ────────────────────────────────────────────────────────────
        doc
            .fillColor('#374151')
            .fontSize(14)
            .font('Helvetica')
            .text('Ce certificat est décerné à', 0, 195, { align: 'center' });

        doc
            .fillColor('#15803d')
            .fontSize(32)
            .font('Helvetica-Bold')
            .text(studentName, 0, 220, { align: 'center' });

        doc
            .fillColor('#374151')
            .fontSize(14)
            .font('Helvetica')
            .text('pour avoir complété avec succès le cours', 0, 270, { align: 'center' });

        doc
            .fillColor('#1e3a5f')
            .fontSize(22)
            .font('Helvetica-Bold')
            .text(`« ${courseTitle} »`, 0, 295, { align: 'center' });

        // ── Ligne séparatrice ────────────────────────────────────────────────
        doc
            .moveTo(100, 345)
            .lineTo(W - 100, 345)
            .lineWidth(1)
            .stroke('#d1fae5');

        // ── Pied de page : date + ID ─────────────────────────────────────────
        doc
            .fillColor('#6b7280')
            .fontSize(11)
            .font('Helvetica')
            .text(`Date de délivrance : ${formatDateFr(deliveredAt)}`, 80, 365)
            .text(`Identifiant du certificat : ${certificatId}`, 80, 382);

        // ── Sceau / tampon visuel ────────────────────────────────────────────
        doc
            .circle(W - 130, 380, 45)
            .lineWidth(2)
            .stroke('#15803d');
        doc
            .fillColor('#15803d')
            .fontSize(9)
            .font('Helvetica-Bold')
            .text('SAFOUA', W - 158, 368, { width: 56, align: 'center' })
            .text('ACADEMY', W - 158, 380, { width: 56, align: 'center' })
            .text('✓ VALIDÉ', W - 158, 392, { width: 56, align: 'center' });

        doc.end();

    } catch (error) {
        console.error('Erreur downloadCertificate:', error);
        if (!res.headersSent) {
            return res.status(500).json({ message: 'Erreur serveur lors de la génération du PDF.' });
        }
    }
};
