const Enrollment = require('../models/Enrollment');
const Course = require('../models/Course');
const { Student } = require('../models/User');

// --- 1. SYSTÈME DE RECOMMANDATION (Type Algorithme Réseaux Sociaux) ---
exports.getRecommendations = async (req, res) => {
    try {
        const etudiant_id = req.user._id;

        // Étape 1 : Récupérer les cours auxquels l'étudiant est déjà inscrit
        const mesInscriptions = await Enrollment.find({ etudiant_id }).populate('cours_id');
        
        // Si l'étudiant n'a aucun cours, on lui propose les cours les plus récents (par défaut)
        if (mesInscriptions.length === 0) {
            const coursParDefaut = await Course.find().sort('-createdAt').limit(5);
            return res.status(200).json({ recommandations: coursParDefaut });
        }

        // Étape 2 : Extraire les catégories et niveaux préférés de l'étudiant
        const categoriesPreferees = mesInscriptions.map(insc => insc.cours_id.categorie);
        const coursInscritsIds = mesInscriptions.map(insc => insc.cours_id._id);

        // Étape 3 : L'Algorithme - Chercher des cours dans ces catégories, mais qu'il n'a pas encore pris
        const recommandations = await Course.find({
            categorie: { $in: categoriesPreferees }, // Cours de la même catégorie
            _id: { $nin: coursInscritsIds }          // EXCLURE les cours déjà achetés/inscrits
        })
        .limit(5) // On limite à 5 recommandations
        .populate('enseignant_id', 'nom prenom');

        res.status(200).json({
            message: "Recommandations générées avec succès",
            recommandations
        });

    } catch (error) {
        res.status(500).json({ message: "Erreur lors de la génération des recommandations.", error: error.message });
    }
};

// --- 2. GÉNÉRATION DU RAPPORT DE PROGRESSION (IA) ---
exports.generateProgressReport = async (req, res) => {
    try {
        const etudiant_id = req.user._id;

        // Récupérer les données de l'étudiant
        const etudiant = await Student.findById(etudiant_id);
        const inscriptions = await Enrollment.find({ etudiant_id }).populate('cours_id');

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