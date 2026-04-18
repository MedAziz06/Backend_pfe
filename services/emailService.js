const nodemailer = require('nodemailer');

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

module.exports = { sendOtpEmail, sendResetPasswordEmail };
