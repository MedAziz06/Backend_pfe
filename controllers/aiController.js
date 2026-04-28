const AIPerformance = require('../models/AIPerformance');
const Progression = require('../models/Progression');
const Course = require('../models/Course');
const { User } = require('../models/User'); 
const axios = require('axios');
const fs = require('fs');
const https = require('https');

// --- FONCTIONS UTILITAIRES (Nouveau) ---

/**
 * Nettoie le texte arabe pour une comparaison efficace
 * Supprime le Tashkeel (voyelles) et normalise les Alifs
 */
const normalizeArabic = (text) => {
    if (!text) return "";
    return text
        .replace(/[\u064B-\u0652]/g, "") // Supprime Fatha, Kasra, Damma, etc.
        .replace(/[أإآ]/g, "ا")         // Normalise les différentes formes d'Alif
        .replace(/ة/g, "ه")             // Normalise Ta Marbuta
        .replace(/[^\u0621-\u064A\s]/g, "") // Supprime la ponctuation non arabe
        .trim();
};

/**
 * Base de données des versets de référence (À étendre selon tes besoins)
 */
const quranReference = {
    "ikhlas": "قل هو الله أحد الله الصمد لم يلد ولم يولد ولم يكن له كفوا أحد",
    "fatiha": "الحمد لله رب العالمين الرحمن الرحيم مالك يوم الدين إياك نعبد وإياك نستعين اهدنا الصراط المستقيم صراط الذين أنعمت عليهم غير المغضوب عليهم ولا الضالين",
    "kawthar": "إنا أعطيناك الكوثر فصل لربك وانحر إن شانئك هو الأبتر"
};

// --- 1. SYSTÈME DE RECOMMANDATION ---
exports.getRecommendations = async (req, res) => {
    try {
        const etudiant_id = req.user._id;
        const mesInscriptions = await Progression.find({ etudiant_id }).populate('cours_id');
        
        if (mesInscriptions.length === 0) {
            const coursParDefaut = await Course.find().sort('-createdAt').limit(5);
            return res.status(200).json({ recommandations: coursParDefaut });
        }

        const categoriesPreferees = mesInscriptions.map(insc => insc.cours_id.categorie);
        const coursInscritsIds = mesInscriptions.map(insc => insc.cours_id._id);

        const recommandations = await Course.find({
            categorie: { $in: categoriesPreferees },
            _id: { $nin: coursInscritsIds }
        })
        .limit(5)
        .populate('enseignant_id', 'nom prenom');

        res.status(200).json({ message: "Recommandations générées avec succès", recommandations });
    } catch (error) {
        res.status(500).json({ message: "Erreur recommandations", error: error.message });
    }
};

// --- 2. ANALYSE DU TAJWEED (Modifié pour le calcul du score) ---
exports.analyzeTajweed = async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ message: "Audio manquant" });

        const audioPath = req.file.path;
        const audioData = fs.readFileSync(audioPath);
        const token = process.env.HUGGING_FACE_TOKEN;
        const surahKey = req.body.surahKey || "ikhlas"; // Clé reçue du Frontend

        console.log(`--- ANALYSE TAJWEED : ${surahKey} ---`);

        const options = {
            hostname: 'router.huggingface.co',
            path: '/hf-inference/models/openai/whisper-large-v3-turbo',
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'audio/wav',
                'Content-Length': audioData.length
            }
        };

        const callIA = () => {
            return new Promise((resolve, reject) => {
                const request = https.request(options, (response) => {
                    let body = '';
                    response.on('data', (chunk) => body += chunk);
                    response.on('end', () => {
                        try {
                            const data = JSON.parse(body);
                            resolve({ statusCode: response.statusCode, data });
                        } catch (e) {
                            resolve({ statusCode: response.statusCode, data: body });
                        }
                    });
                });
                request.on('error', (err) => reject(err));
                request.write(audioData);
                request.end();
            });
        };

        const resultIA = await callIA();

        if (resultIA.statusCode === 503) {
            if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
            return res.status(503).json({ message: "L'IA se réveille, réessayez dans 20 secondes." });
        }

        // --- LOGIQUE DE CORRECTION RÉELLE ---
        const texteReconnuRaw = resultIA.data.text || "";
        const texteAttenduRaw = quranReference[surahKey] || "";

        // Normalisation
        const texteReconnu = normalizeArabic(texteReconnuRaw);
        const texteAttendu = normalizeArabic(texteAttenduRaw);

        // Comparaison par mots
        // ... (haut du code inchangé)

        const motsAttendus = texteAttendu.split(/\s+/);
        const motsReconnus = texteReconnu.split(/\s+/);
        
        let pointsAmelioration = []; 
        let motsCorrects = 0;

        motsAttendus.forEach(mot => {
            if (motsReconnus.includes(mot)) {
                motsCorrects++;
            } else {
                // On utilise les clés exactes de ton code React : mot, suggestion, typeErreur
                pointsAmelioration.push({ 
                    mot: mot, 
                    suggestion: "Vérifiez l'articulation de ce mot.",
                    typeErreur: "Prononciation" 
                });
            }
        });

        const scoreFinal = Math.round((motsCorrects / motsAttendus.length) * 100);

        if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);

        res.status(200).json({
            resultat: {
                score: scoreFinal,
                feedback: scoreFinal >= 90 ? "Excellent Tajweed !" : "Continuez vos efforts.",
                errors: pointsAmelioration, // Ce tableau contient maintenant les bons objets
                texteReconnu: texteReconnuRaw
            }
        });
// ...

    } catch (error) {
        console.error("❌ ERREUR :", error.message);
        if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        res.status(500).json({ message: "Erreur critique", detail: error.message });
    }
};
// --- 3. GÉNÉRATION DU RAPPORT DE PROGRESSION (Existant) ---
exports.generateProgressReport = async (req, res) => {
    try {
        const etudiant_id = req.user._id;

        // Récupérer les données de l'étudiant
        const etudiant = await Student.findById(etudiant_id);
        const inscriptions = await Progression.find({ etudiant_id }).populate('cours_id');

        if (inscriptions.length === 0) {
            return res.status(200).json({ rapport: "Vous n'avez pas encore commencé de cours. Explorez notre catalogue pour débuter votre apprentissage !" });
        }

        // Calculer les statistiques
        let coursTermines = 0;
        let coursEnCours = 0;
        let detailsCours = [];

        inscriptions.forEach(insc => {
            if (insc.progression === 100) {
                coursTermines++;
            } else {
                coursEnCours++;
            }
            detailsCours.push(`- ${insc.cours_id.titre} : ${insc.progression}% complété.`);
        });

        // 🤖 Simulation d'une IA générative (Tu pourras remplacer ceci par un vrai appel API à Gemini ou OpenAI plus tard si tu le souhaites)
        let rapportIA = `Bonjour ${etudiant.nom}, voici votre rapport d'apprentissage généré par notre système.\n\n`;
        rapportIA += `📊 **Bilan Global** : Votre progression générale est de ${etudiant.progression}%.\n`;
        rapportIA += `Vous avez terminé ${coursTermines} cours et vous avez actuellement ${coursEnCours} cours en cours d'apprentissage.\n\n`;
       
        rapportIA += `📚 **Détail de vos cours** :\n${detailsCours.join('\n')}\n\n`;

        if (etudiant.progression > 80) {
            rapportIA += `🌟 **Analyse de l'IA** : Excellent travail ! Vous êtes très assidu. Continuez sur cette lancée pour maîtriser vos sujets.`;
        } else if (etudiant.progression > 30) {
            rapportIA += `📈 **Analyse de l'IA** : Vous êtes sur la bonne voie. Essayez de consacrer un peu plus de temps cette semaine pour finaliser vos cours en cours.`;
        } else {
            rapportIA += `🚀 **Analyse de l'IA** : C'est le début de votre aventure ! N'hésitez pas à regarder une leçon aujourd'hui pour faire monter votre jauge de progression.`;
        }

        res.status(200).json({
            message: "Rapport généré avec succès",
            rapport: rapportIA,
            statistiques: { coursTermines, coursEnCours, progressionGlobale: etudiant.progression }
        });

    } catch (error) {
        res.status(500).json({ message: "Erreur lors de la génération du rapport.", error: error.message });
    }
};