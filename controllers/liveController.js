const LiveSession = require('../models/LiveSession');
const Inscription = require('../models/Inscription'); // Pour trouver les étudiants inscrits
const { sendEmail } = require('../services/emailService'); // Votre service de mail existant

exports.startLive = async (req, res) => {
  try {
    const { courseId, roomId } = req.body;
    const teacherId = req.user.id; // Récupéré via authMiddleware

    // 1. Créer la session live en Base de Données
    const newLive = await LiveSession.create({
      courseId,
      teacherId,
      roomId,
      status: 'active'
    });

    // 2. Récupérer tous les étudiants inscrits à ce cours spécifique
    const enrollments = await Inscription.find({ cours_id: courseId }).populate('etudiant_id');

    // 3. Envoyer un e-mail à chaque étudiant inscrit
    // On envoie directement le lien Jitsi pour que les étudiants puissent rejoindre depuis n'importe quel appareil
    const liveLink = `https://meet.jit.si/${roomId}`;
    
    enrollments.forEach(enroll => {
      if (enroll.etudiant_id && enroll.etudiant_id.email) {
        sendEmail({
          to: enroll.etudiant_id.email,
          subject: `🔴 Live en direct - Safoua Academy`,
          html: `
            <!DOCTYPE html>
            <html lang="fr">
            <head><meta charset="UTF-8"/></head>
            <body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
              <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
                <tr><td align="center">
                  <table width="520" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
                    <tr>
                      <td style="background:linear-gradient(135deg,#dc2626,#b91c1c);padding:32px 40px;text-align:center;">
                        <p style="margin:0;font-size:48px;">🔴</p>
                        <h1 style="margin:8px 0 0;color:#ffffff;font-size:22px;font-weight:700;">Cours en Direct !</h1>
                        <p style="margin:6px 0 0;color:rgba(255,255,255,0.85);font-size:13px;">Safoua Academy</p>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding:40px 40px 32px;">
                        <p style="margin:0 0 16px;color:#374151;font-size:16px;">Bonjour <strong>${enroll.etudiant_id.nom}</strong>,</p>
                        <p style="margin:0 0 24px;color:#6b7280;font-size:14px;line-height:1.7;">
                          Votre enseignant vient de lancer un <strong>cours en direct (Live)</strong> pour votre formation.<br/>
                          Rejoignez la salle maintenant en cliquant sur le bouton ci-dessous.
                        </p>
                        <div style="text-align:center;margin:32px 0;">
                          <a href="${liveLink}" 
                             style="padding:16px 32px;background:#dc2626;color:white;text-decoration:none;border-radius:10px;font-size:16px;font-weight:bold;display:inline-block;">
                            📹 Rejoindre le Live maintenant
                          </a>
                        </div>
                        <p style="margin:0;color:#9ca3af;font-size:12px;text-align:center;">
                          Ou copiez ce lien dans votre navigateur :<br/>
                          <span style="color:#2563eb;">${liveLink}</span>
                        </p>
                      </td>
                    </tr>
                    <tr>
                      <td style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:16px 40px;text-align:center;">
                        <p style="margin:0;color:#9ca3af;font-size:11px;">© ${new Date().getFullYear()} Safoua Academy · Tous droits réservés</p>
                      </td>
                    </tr>
                  </table>
                </td></tr>
              </table>
            </body>
            </html>
          `
        });
      }
    });

    res.status(201).json({ message: "Live lancé et e-mails envoyés aux étudiants.", live: newLive });
  } catch (error) {
    res.status(500).json({ message: "Erreur lors du lancement du live.", error: error.message });
  }
};

exports.endLive = async (req, res) => {
  try {
    const { liveId } = req.params;
    await LiveSession.findByIdAndUpdate(liveId, { status: 'ended', endedAt: Date.now() });
    res.json({ message: "Live terminé avec succès." });
  } catch (error) {
    res.status(500).json({ message: "Erreur.", error: error.message });
  }
};