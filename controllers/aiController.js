const AIPerformance = require('../models/AIPerformance');
const Progression = require('../models/Progression');
const Course = require('../models/Course');
const { User } = require('../models/User'); 
const axios = require('axios');
const fs = require('fs');
const https = require('https');
const Flashcard = require('../models/Flashcard');
const Lesson    = require('../models/Lesson');
// --- FONCTIONS UTILITAIRES (Nouveau) ---

/**
 * Nettoie le texte arabe pour une comparaison efficace
 * Supprime le Tashkeel (voyelles) et normalise les Alifs
 */
// دالة تنظيف النص للمقارنة
const normalizeArabic = (text) => {
    if (!text) return '';
    return text
        .replace(/[\u064B-\u065F]/g, '')  // حذف التشكيل
        .replace(/[أإآا]/g, 'ا')           // توحيد الألف
        .replace(/ة/g, 'ه')               // توحيد التاء المربوطة
        .replace(/ى/g, 'ي')               // توحيد الألف المقصورة
        .replace(/\s+/g, ' ')             // توحيد المسافات
        .trim();
};
 
const similarity = (s1, s2) => {
    if (!s1 || !s2) return 0;
    const a = normalizeArabic(s1);
    const b = normalizeArabic(s2);
    const dp = Array.from({ length: a.length + 1 }, (_, i) =>
        Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
    );
    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            dp[i][j] = a[i-1] === b[j-1]
                ? dp[i-1][j-1]
                : 1 + Math.min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1]);
        }
    }
    const maxLen = Math.max(a.length, b.length);
    return maxLen === 0 ? 100 : Math.round((1 - dp[a.length][b.length] / maxLen) * 100);
};
 
// ✅ اسم موحد surahTexts — لا quranReference
const surahTexts = {
    ikhlas:   'قل هو الله أحد الله الصمد لم يلد ولم يولد ولم يكن له كفوا أحد',
    fatiha:   'بسم الله الرحمن الرحيم الحمد لله رب العالمين الرحمن الرحيم مالك يوم الدين إياك نعبد وإياك نستعين اهدنا الصراط المستقيم صراط الذين أنعمت عليهم غير المغضوب عليهم ولا الضالين',
    nas:      'قل أعوذ برب الناس ملك الناس إله الناس من شر الوسواس الخناس الذي يوسوس في صدور الناس من الجنة والناس',
    falaq:    'قل أعوذ برب الفلق من شر ما خلق ومن شر غاسق إذا وقب ومن شر النفاثات في العقد ومن شر حاسد إذا حسد',
    kawthar:  'إنا أعطيناك الكوثر فصل لربك وانحر إن شانئك هو الأبتر',
    nasr:     'إذا جاء نصر الله والفتح ورأيت الناس يدخلون في دين الله أفواجا فسبح بحمد ربك واستغفره إنه كان توابا',
    masad:    'تبت يدا أبي لهب وتب ما أغنى عنه ماله وما كسب سيصلى نارا ذات لهب وامرأته حمالة الحطب في جيدها حبل من مسد',
    kafiroun: 'قل يا أيها الكافرون لا أعبد ما تعبدون ولا أنتم عابدون ما أعبد ولا أنا عابد ما عبدتم ولا أنتم عابدون ما أعبد لكم دينكم ولي دين',
    maun:     'أرأيت الذي يكذب بالدين فذلك الذي يدع اليتيم ولا يحض على طعام المسكين فويل للمصلين الذين هم عن صلاتهم ساهون الذين هم يراؤون ويمنعون الماعون',
    quraysh:  'لإيلاف قريش إيلافهم رحلة الشتاء والصيف فليعبدوا رب هذا البيت الذي أطعمهم من جوع وآمنهم من خوف',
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
 
// --- 2. ANALYSE DU TAJWEED ---
exports.analyzeTajweed = async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ message: "Audio manquant" });
 
        const audioPath = req.file.path;
        const audioData = fs.readFileSync(audioPath);
        const token     = process.env.HUGGING_FACE_TOKEN;
        const surahKey  = req.body.surahKey || 'ikhlas';
 
 
        if (!token) {
            if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
            return res.status(500).json({ message: "Token Hugging Face manquant dans .env" });
        }
 
        // --- Appel Hugging Face ---
        const callIA = () => new Promise((resolve, reject) => {
            const options = {
                hostname: 'router.huggingface.co',
                path: '/hf-inference/models/tarteel-ai/whisper-base-ar-quran',
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'audio/wav',
                    'Content-Length': audioData.length,
                    'Accept': 'application/json',
                }
            };
 
            const request = https.request(options, (response) => {
                let body = '';
                response.on('data', chunk => body += chunk);
                response.on('end', () => {
                    try {
                        resolve({ statusCode: response.statusCode, data: JSON.parse(body) });
                    } catch {
                        resolve({ statusCode: response.statusCode, data: { text: '' } });
                    }
                });
            });
 
            request.on('error', reject);
            request.write(audioData);
            request.end();
        });
 
        const resultIA = await callIA();
 
        if (resultIA.statusCode === 503) {
            if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
            return res.status(503).json({
                message: "L'IA se réveille, réessayez dans 20 secondes.",
                estimated_time: resultIA.data?.estimated_time ?? 20
            });
        }
 
        if (resultIA.statusCode === 401 || resultIA.statusCode === 403) {
            if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
            return res.status(401).json({ message: "Token Hugging Face invalide." });
        }
 
        // --- النص المعترف به ---
        const texteReconnuRaw = resultIA.data?.text || '';
 
        // ✅ surahTexts وليس quranReference
        const texteAttenduRaw = surahTexts[surahKey] || '';
 
        if (!texteAttenduRaw) {
            console.warn(`⚠️ Aucun texte de référence pour : ${surahKey}`);
        }
 
        if (!texteReconnuRaw) {
            if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
            return res.status(200).json({
                resultat: {
                    score: 0,
                    feedback: "Aucun son détecté. Vérifiez votre microphone et réessayez.",
                    errors: [],
                    texteReconnu: '',
                    texteAttendu: texteAttenduRaw,
                }
            });
        }
 
        // --- Score Levenshtein ---
        const scoreLevenshtein = similarity(texteReconnuRaw, texteAttenduRaw);
 
        // --- Comparaison mot par mot ---
        const motsAttendus = normalizeArabic(texteAttenduRaw).split(/\s+/).filter(Boolean);
        const motsReconnus = normalizeArabic(texteReconnuRaw).split(/\s+/).filter(Boolean);
 
        let motsCorrects = 0;
        const pointsAmelioration = [];
 
        motsAttendus.forEach((mot, idx) => {
            if (motsReconnus.includes(mot)) {
                motsCorrects++;
            } else {
                const motRecu = motsReconnus[idx] || '';
                pointsAmelioration.push({
                    mot,
                    motRecu: motRecu || '(non prononcé)',
                    suggestion: motRecu
                        ? `Prononcé "${motRecu}" au lieu de "${mot}"`
                        : `Le mot "${mot}" n'a pas été prononcé`,
                    typeErreur: motRecu ? 'Prononciation' : 'Mot manquant'
                });
            }
        });
 
        // Score combiné
        const scoreMots  = motsAttendus.length > 0
            ? Math.round((motsCorrects / motsAttendus.length) * 100)
            : 0;
        const scoreFinal = Math.round(scoreLevenshtein * 0.7 + scoreMots * 0.3);
 
        let feedback;
        if (scoreFinal >= 90)      feedback = "Excellent Tajweed ! 🌟";
        else if (scoreFinal >= 70) feedback = "Très bien ! Quelques corrections mineures 👍";
        else if (scoreFinal >= 50) feedback = "Bien ! Continuez à pratiquer 📖";
        else                       feedback = "Continuez à pratiquer, vous progressez ! 💪";
 
 
        if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
 
        return res.status(200).json({
            resultat: {
                score: scoreFinal,
                feedback,
                errors: pointsAmelioration,
                texteReconnu: texteReconnuRaw,
                texteAttendu: texteAttenduRaw,
            }
        });
 
    } catch (error) {
        console.error("❌ ERREUR CRITIQUE :", error.message);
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

// --- 4. GÉNÉRATION DE FLASHCARDS AVEC MISTRAL ---
exports.generateFlashcards = async (req, res) => {
  try {
    const { lessonId } = req.params;
    const { nombreCartes = 8 } = req.body;

    const lecon = await Lesson.findById(lessonId)
      .populate('cours_id', 'titre description categorie');
    if (!lecon) return res.status(404).json({ message: 'Leçon introuvable' });

    const titreCours  = lecon.cours_id?.titre       || '';
    const descCours   = lecon.cours_id?.description || '';
    const titreLecon  = lecon.titre                 || '';
    const categorie   = lecon.cours_id?.categorie   || '';

    // Prompt plus strict pour forcer Mistral à répondre en JSON pur
    const prompt = `Tu es un assistant pédagogique. Génère ${nombreCartes} flashcards pour la leçon suivante.

Cours : ${titreCours}
Catégorie : ${categorie}
Leçon : ${titreLecon}
Description : ${descCours}

RÈGLE ABSOLUE : réponds UNIQUEMENT avec le tableau JSON ci-dessous, sans aucun texte avant ou après, sans balises markdown, sans explication.

[{"question":"...","reponse":"..."},{"question":"...","reponse":"..."}]`;

    const ollamaRes = await axios.post(
      'http://localhost:11434/api/generate',
      {
        model: 'mistral',
        prompt,
        stream: false,
        options: {
          temperature: 0.3,  // plus bas = plus prévisible
          num_predict: 2000
        }
      },
      { timeout: 120000 }
    );

    const rawText = ollamaRes.data?.response || '';
    // Nettoyage agressif du texte retourné par Mistral
    let jsonText = rawText
      .replace(/```json/gi, '')  // enlève ```json
      .replace(/```/g, '')       // enlève ```
      .replace(/^\s*[\w\s]*:\s*/m, '') // enlève texte avant le [
      .trim();

    // Extraire uniquement la partie entre [ et ] (le vrai tableau JSON)
    const startIdx = jsonText.indexOf('[');
    const endIdx   = jsonText.lastIndexOf(']');

    if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
      console.error('Pas de tableau JSON trouvé dans:', jsonText.slice(0, 300));
      return res.status(422).json({
        message: 'Mistral n\'a pas retourné un JSON valide. Réessayez.',
        raw: rawText.slice(0, 300)
      });
    }

    jsonText = jsonText.slice(startIdx, endIdx + 1);

    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (parseErr) {
      // Tentative de réparation : enlever la dernière carte incomplète
      console.error('JSON parse error, tentative de réparation...');
      const lastComma = jsonText.lastIndexOf(',{');
      if (lastComma !== -1) {
        try {
          parsed = JSON.parse(jsonText.slice(0, lastComma) + ']');
        } catch {
          return res.status(422).json({
            message: 'JSON invalide même après réparation. Réessayez.',
            raw: rawText.slice(0, 300)
          });
        }
      } else {
        return res.status(422).json({
          message: 'JSON invalide. Réessayez.',
          raw: rawText.slice(0, 300)
        });
      }
    }

    // Filtrer et nettoyer les cartes
    const cartes = parsed
      .filter(c => c && typeof c.question === 'string' && typeof c.reponse === 'string')
      .filter(c => c.question.trim() && c.reponse.trim())
      .map((c, i) => ({
        question: c.question.trim(),
        reponse:  c.reponse.trim(),
        ordre:    i
      }));

    if (cartes.length === 0) {
      return res.status(422).json({
        message: 'Aucune flashcard valide générée. Réessayez.',
        raw: rawText.slice(0, 300)
      });
    }

    // Sauvegarder en base
    const flashcard = await Flashcard.findOneAndUpdate(
      { lecon_id: lessonId },
      {
        lecon_id:  lessonId,
        cours_id:  lecon.cours_id._id,
        cartes,
        generePar: 'mistral',
        modifieLe: new Date()
      },
      { upsert: true, returnDocument: 'after' }
    );

    res.status(200).json({
      message: `${cartes.length} flashcards générées avec succès`,
      flashcard
    });

  } catch (error) {
    console.error('❌ Erreur generateFlashcards:', error.message);
    if (error.code === 'ECONNREFUSED') {
      return res.status(503).json({
        message: 'Ollama n\'est pas démarré. Lancez : ollama serve',
        error: error.message
      });
    }
    res.status(500).json({
      message: 'Erreur génération flashcards',
      error: error.message
    });
  }
};

// --- 5. MISE À JOUR / CRÉATION MANUELLE DES FLASHCARDS (enseignant) ---
exports.updateFlashcards = async (req, res) => {
  try {
    const { lessonId } = req.params;
    const { cartes } = req.body;

    if (!Array.isArray(cartes)) {
      return res.status(400).json({ message: 'Tableau de cartes invalide' });
    }

    // Cartes vides autorisées (suppression), mais on filtre les cartes incomplètes
    const cartesValidees = cartes
      .filter(c => c.question?.trim() && c.reponse?.trim())
      .map((c, i) => ({
        question: c.question.trim(),
        reponse:  c.reponse.trim(),
        ordre:    i
      }));

    // Récupérer la leçon pour obtenir le cours_id (nécessaire pour upsert)
    const lecon = await Lesson.findById(lessonId);
    if (!lecon) return res.status(404).json({ message: 'Leçon introuvable' });

    // Upsert : crée le document s'il n'existe pas encore
    const flashcard = await Flashcard.findOneAndUpdate(
      { lecon_id: lessonId },
      {
        lecon_id:  lessonId,
        cours_id:  lecon.cours_id,
        cartes:    cartesValidees,
        generePar: 'enseignant',
        modifieLe: new Date()
      },
      { upsert: true, returnDocument: 'after', new: true }
    );

    res.status(200).json({ message: 'Flashcards sauvegardées', flashcard });
  } catch (error) {
    res.status(500).json({ message: 'Erreur sauvegarde flashcards', error: error.message });
  }
};

// --- 6. RÉCUPÉRER LES FLASHCARDS D'UNE LEÇON ---
exports.getFlashcards = async (req, res) => {
  try {
    const { lessonId } = req.params;
    const flashcard = await Flashcard.findOne({ lecon_id: lessonId });
    
    // Pas de flashcards = normal, pas une erreur serveur → 200 + exists:false
    if (!flashcard) {
      return res.status(200).json({ 
        message: 'Aucune flashcard pour cette leçon',
        exists: false 
      });
    }
    
    res.status(200).json({ flashcard, exists: true });
  } catch (error) {
    res.status(500).json({ 
      message: 'Erreur récupération flashcards', 
      error: error.message 
    });
  }
};
