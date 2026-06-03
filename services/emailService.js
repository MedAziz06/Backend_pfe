const nodemailer = require('nodemailer');
const { clientUrl } = require('../config/appUrls');

// --- Configuration du transporteur SMTP ---
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

/**
 * Envoie un e-mail contenant le code OTP à 6 chiffres.
 * @param {string} toEmail  - Adresse e-mail du destinataire
 * @param {string} otpCode  - Le code OTP en clair (6 chiffres)
 */
const sendOtpEmail = async (toEmail, otpCode) => {
  const mailOptions = {
    from: `"Safoua Academy" <${process.env.EMAIL_USER}>`,
    to: toEmail,
    subject: '🔐 Votre code de vérification Safoua Academy',
    html: `
      <!DOCTYPE html>
      <html lang="fr">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
      </head>
      <body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
          <tr>
            <td align="center">
              <table width="520" cellpadding="0" cellspacing="0"
                     style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
                <!-- Header -->
                <tr>
                  <td style="background:linear-gradient(135deg,#059669,#0284c7);padding:32px 40px;text-align:center;">
                    <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:700;letter-spacing:-0.5px;">
                      Safoua Academy
                    </h1>
                    <p style="margin:6px 0 0;color:rgba(255,255,255,0.85);font-size:13px;">
                      Vérification de votre adresse e-mail
                    </p>
                  </td>
                </tr>
                <!-- Body -->
                <tr>
                  <td style="padding:40px 40px 32px;">
                    <p style="margin:0 0 8px;color:#374151;font-size:15px;">Bonjour,</p>
                    <p style="margin:0 0 24px;color:#6b7280;font-size:14px;line-height:1.6;">
                      Voici votre code de vérification à usage unique.
                      Il est valide pendant <strong>10 minutes</strong>.
                    </p>

                    <!-- OTP Box -->
                    <div style="background:#f0fdf4;border:2px dashed #34d399;border-radius:12px;
                                padding:24px;text-align:center;margin-bottom:28px;">
                      <p style="margin:0 0 6px;color:#065f46;font-size:12px;font-weight:600;
                                 text-transform:uppercase;letter-spacing:0.1em;">Code OTP</p>
                      <p style="margin:0;color:#059669;font-size:42px;font-weight:800;
                                 letter-spacing:12px;font-family:'Courier New',monospace;">
                        ${otpCode}
                      </p>
                    </div>

                    <p style="margin:0;color:#9ca3af;font-size:12px;line-height:1.5;">
                      Si vous n'avez pas demandé ce code, ignorez cet e-mail.<br/>
                      Ne partagez jamais ce code avec qui que ce soit.
                    </p>
                  </td>
                </tr>
                <!-- Footer -->
                <tr>
                  <td style="background:#f9fafb;border-top:1px solid #e5e7eb;
                              padding:16px 40px;text-align:center;">
                    <p style="margin:0;color:#9ca3af;font-size:11px;">
                      © ${new Date().getFullYear()} Safoua Academy · Tous droits réservés
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `,
  };

  await transporter.sendMail(mailOptions);
};

/**
 * Envoie un e-mail avec le lien de réinitialisation du mot de passe.
 * @param {string} toEmail - Adresse e-mail du destinataire
 * @param {string} resetLink - Le lien de réinitialisation
 */
const sendResetPasswordEmail = async (toEmail, resetLink) => {
  const mailOptions = {
    from: `"Safoua Academy" <${process.env.EMAIL_USER}>`,
    to: toEmail,
    subject: '🔒 Réinitialisation de votre mot de passe Safoua Academy',
    html: `
      <!DOCTYPE html>
      <html lang="fr">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
      </head>
      <body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
          <tr>
            <td align="center">
              <table width="520" cellpadding="0" cellspacing="0"
                     style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
                <!-- Header -->
                <tr>
                  <td style="background:linear-gradient(135deg,#059669,#0284c7);padding:32px 40px;text-align:center;">
                    <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:700;letter-spacing:-0.5px;">
                      Safoua Academy
                    </h1>
                    <p style="margin:6px 0 0;color:rgba(255,255,255,0.85);font-size:13px;">
                      Réinitialisation du mot de passe
                    </p>
                  </td>
                </tr>
                <!-- Body -->
                <tr>
                  <td style="padding:40px 40px 32px;">
                    <p style="margin:0 0 8px;color:#374151;font-size:15px;">Bonjour,</p>
                    <p style="margin:0 0 24px;color:#6b7280;font-size:14px;line-height:1.6;">
                      Vous avez demandé la réinitialisation de votre mot de passe.
                      Veuillez cliquer sur le bouton ci-dessous pour créer un nouveau mot de passe.
                      Ce lien est valide pendant <strong>1 heure</strong>.
                    </p>

                    <!-- Reset Button -->
                    <div style="text-align:center;margin-bottom:28px;">
                      <a href="${resetLink}" style="background:#059669;color:#ffffff;padding:12px 24px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">Réinitialiser mon mot de passe</a>
                    </div>

                    <p style="margin:0;color:#9ca3af;font-size:12px;line-height:1.5;">
                      Si vous n'avez pas demandé cette réinitialisation, veuillez ignorer cet e-mail.
                    </p>
                  </td>
                </tr>
                <!-- Footer -->
                <tr>
                  <td style="background:#f9fafb;border-top:1px solid #e5e7eb;
                              padding:16px 40px;text-align:center;">
                    <p style="margin:0;color:#9ca3af;font-size:11px;">
                      © ${new Date().getFullYear()} Safoua Academy · Tous droits réservés
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `,
  };

  await transporter.sendMail(mailOptions);
};

/**
 * Envoie un e-mail informant l'enseignant de son statut de candidature.
 * @param {string} toEmail - Adresse e-mail de l'enseignant
 * @param {string} status - 'approved' ou 'rejected'
 * @param {string} nomComplet - Le nom de l'enseignant
 */
const sendTeacherStatusEmail = async (toEmail, status, nomComplet) => {
  const isApproved = status === 'approved';
  const subject = isApproved 
    ? '🎉 Félicitations ! Votre candidature a été acceptée'
    : 'ℹ️ Mise à jour concernant votre candidature';

  const message = isApproved
    ? `Nous avons le plaisir de vous informer que votre candidature pour rejoindre Safoua Academy en tant qu'enseignant a été <strong>acceptée</strong> !<br/><br/>Vous pouvez dès à présent vous connecter à votre espace enseignant et commencer à créer vos cours.`
    : `Nous vous remercions pour l'intérêt que vous portez à Safoua Academy.<br/><br/>Après étude de votre dossier, nous sommes au regret de vous informer que nous ne pouvons pas donner une suite favorable à votre candidature pour le moment.`;

  const mailOptions = {
    from: `"Safoua Academy" <${process.env.EMAIL_USER}>`,
    to: toEmail,
    subject: subject,
    html: `
      <!DOCTYPE html>
      <html lang="fr">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
      </head>
      <body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
          <tr>
            <td align="center">
              <table width="520" cellpadding="0" cellspacing="0"
                     style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
                <!-- Header -->
                <tr>
                  <td style="background:linear-gradient(135deg,#059669,#0284c7);padding:32px 40px;text-align:center;">
                    <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:700;letter-spacing:-0.5px;">
                      Safoua Academy
                    </h1>
                    <p style="margin:6px 0 0;color:rgba(255,255,255,0.85);font-size:13px;">
                      Candidature Enseignant
                    </p>
                  </td>
                </tr>
                <!-- Body -->
                <tr>
                  <td style="padding:40px 40px 32px;">
                    <p style="margin:0 0 8px;color:#374151;font-size:15px;">Bonjour ${nomComplet},</p>
                    <p style="margin:0 0 24px;color:#6b7280;font-size:14px;line-height:1.6;">
                      ${message}
                    </p>
                    <p style="margin:0;color:#9ca3af;font-size:12px;line-height:1.5;">
                      L'équipe Safoua Academy
                    </p>
                  </td>
                </tr>
                <!-- Footer -->
                <tr>
                  <td style="background:#f9fafb;border-top:1px solid #e5e7eb;
                              padding:16px 40px;text-align:center;">
                    <p style="margin:0;color:#9ca3af;font-size:11px;">
                      © ${new Date().getFullYear()} Safoua Academy · Tous droits réservés
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `,
  };

  await transporter.sendMail(mailOptions);
};

/**
 * Envoie un e-mail informant l'enseignant du statut de son cours.
 * @param {string} toEmail - Adresse e-mail de l'enseignant
 * @param {string} status - 'approved' ou 'rejected'
 * @param {string} nomComplet - Le nom de l'enseignant
 * @param {string} titreCours - Le titre du cours concerné
 * @param {string[]} [remarques] - Remarques de l'admin (optionnel)
 */
const sendCourseStatusEmail = async (toEmail, status, nomComplet, titreCours, remarques = []) => {
  const isApproved = status === 'approved';
  const subject = isApproved
    ? `✅ Votre cours "${titreCours}" a été approuvé !`
    : `📋 Décision concernant votre cours "${titreCours}"`;

  const headerColor = isApproved
    ? 'linear-gradient(135deg,#059669,#0284c7)'
    : 'linear-gradient(135deg,#dc2626,#9333ea)';

  const statusBadge = isApproved
    ? `<div style="background:#f0fdf4;border:2px solid #34d399;border-radius:12px;padding:16px 24px;text-align:center;margin-bottom:24px;">
        <p style="margin:0;color:#059669;font-size:18px;font-weight:800;">✅ APPROUVÉ — En ligne</p>
      </div>`
    : `<div style="background:#fef2f2;border:2px solid #fca5a5;border-radius:12px;padding:16px 24px;text-align:center;margin-bottom:24px;">
        <p style="margin:0;color:#dc2626;font-size:18px;font-weight:800;">❌ REFUSÉ</p>
      </div>`;

  const message = isApproved
    ? `Nous avons le plaisir de vous informer que votre cours <strong>"${titreCours}"</strong> a été <strong>examiné et approuvé</strong> par notre équipe pédagogique.<br/><br/>Il est désormais visible et disponible pour les étudiants sur la plateforme Safoua Academy.`
    : `Après examen attentif de votre cours <strong>"${titreCours}"</strong>, notre équipe pédagogique a décidé de ne pas l'approuver en l'état.<br/><br/>Vous pouvez apporter les modifications nécessaires et soumettre à nouveau votre cours pour validation.`;

  const remarquesSection = remarques.length > 0
    ? `<div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:12px;padding:20px;margin-top:20px;">
        <p style="margin:0 0 12px;color:#92400e;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;">
          💬 Remarques de l'administrateur
        </p>
        ${remarques.map(r => `
          <div style="background:white;border-radius:8px;padding:12px 16px;margin-bottom:8px;border-left:3px solid #f59e0b;">
            <p style="margin:0;color:#374151;font-size:14px;line-height:1.6;">${r.texte}</p>
            <p style="margin:6px 0 0;color:#9ca3af;font-size:11px;">${new Date(r.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          </div>
        `).join('')}
      </div>`
    : '';

  const mailOptions = {
    from: `"Safoua Academy" <${process.env.EMAIL_USER}>`,
    to: toEmail,
    subject,
    html: `
      <!DOCTYPE html>
      <html lang="fr">
      <head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/></head>
      <body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
          <tr><td align="center">
            <table width="560" cellpadding="0" cellspacing="0"
                   style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
              <tr>
                <td style="background:${headerColor};padding:32px 40px;text-align:center;">
                  <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:700;letter-spacing:-0.5px;">Safoua Academy</h1>
                  <p style="margin:6px 0 0;color:rgba(255,255,255,0.85);font-size:13px;">Décision sur votre cours</p>
                </td>
              </tr>
              <tr>
                <td style="padding:40px 40px 32px;">
                  <p style="margin:0 0 8px;color:#374151;font-size:15px;">Bonjour ${nomComplet},</p>
                  ${statusBadge}
                  <p style="margin:0 0 20px;color:#6b7280;font-size:14px;line-height:1.7;">${message}</p>
                  <div style="background:#f9fafb;border-radius:10px;padding:16px;margin-bottom:16px;">
                    <p style="margin:0;color:#374151;font-size:13px;"><strong>📚 Cours :</strong> ${titreCours}</p>
                  </div>
                  ${remarquesSection}
                  ${!isApproved ? `<div style="text-align:center;margin-top:28px;"><a href="${clientUrl('/dashboard-enseignant')}" style="background:#059669;color:#ffffff;padding:12px 28px;text-decoration:none;border-radius:10px;font-weight:bold;font-size:14px;display:inline-block;">Modifier mon cours</a></div>` : ''}
                  <p style="margin:24px 0 0;color:#9ca3af;font-size:12px;">L'équipe pédagogique Safoua Academy</p>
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
    `,
  };

  await transporter.sendMail(mailOptions);
};

/**
 * Envoie un e-mail générique (ex: notification de live)
 * @param {Object} options - Les options de l'e-mail { to, subject, html }
 */
const sendEmail = async (options) => {
  const mailOptions = {
    from: `"Safoua Academy" <${process.env.EMAIL_USER}>`,
    to: options.to,
    subject: options.subject,
    html: options.html,
  };
  await transporter.sendMail(mailOptions);
};

module.exports = { sendOtpEmail, sendResetPasswordEmail, sendTeacherStatusEmail, sendCourseStatusEmail, sendEmail };
