const axios = require('axios');
const { User } = require('../models/User');
const Course = require('../models/Course');
const Lesson = require('../models/Lesson');
const Inscription = require('../models/Inscription');
const Progression = require('../models/Progression');

// ── Vérification des imports ──────────────────────────────────
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434/api/generate';
const MODEL = process.env.OLLAMA_MODEL || 'mistral';

// ── Correction 1 : Détection de langue ───────────────────────
const isArabic = (text) => {
  const arabicChars = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const totalChars  = text.replace(/\s/g, '').length;
  // Considéré arabe si plus de 30% des caractères sont arabes
  return totalChars > 0 && (arabicChars / totalChars) > 0.3;
};

// ── Correction 2 : System prompt adapté selon la langue ──────
const buildSystemPrompt = (context, studentName, langue) => {
  if (langue === 'ar') {
    return `أنت مساعد ذكي لأكاديمية صفوة للتعلم الإلكتروني.
اسم الطالب: ${studentName}

=== بيانات الطالب ===
${context}

=== قواعد صارمة يجب اتباعها ===
1. يجب أن تجيب باللغة العربية فقط وبدون استثناء
2. لا تكتب أي كلمة بالفرنسية أو الإنجليزية أبداً
3. استخدم البيانات الحقيقية للطالب في إجابتك
4. كن مختصراً ومفيداً (2-4 جمل فقط)
5. كن مشجعاً وودوداً مع الطالب`.trim();
  }

  return `Tu es l'assistant de Safoua Academy (e-learning islamique).
Tu parles à ${studentName}.

=== Données de l'étudiant ===
${context}

=== Règles STRICTES ===
1. Réponds UNIQUEMENT en français, sans exception
2. N'écris JAMAIS en arabe ou en anglais
3. Utilise les vraies données ci-dessus
4. Sois court et utile (2-4 phrases max)
5. Sois encourageant et bienveillant`.trim();
};

// ── Contexte étudiant ALLÉGÉ (moins de tokens) ───────────────
const buildStudentContext = async (userId) => {
  try {
    const user = await User.findById(userId)
      .select('nom_complet email').lean();

    const inscriptions = await Inscription.find({
      etudiant_id: userId, statut: 'active'
    }).populate('cours_id', 'titre').lean();

    const progressions = await Progression.find({
      etudiant_id: userId
    }).select('cours_id progression').lean();

    const catalogue = await Course.find({ status: { $in: ['approved', 'publié'] } })
      .select('titre niveau prix').lean();

    const studentName = user?.nom_complet || 'étudiant';

    // Résumé COURT des cours inscrits
    const coursInscrits = inscriptions.map(ins => {
      const cours = ins.cours_id;
      if (!cours) return null;
      const prog = progressions.find(
        p => String(p.cours_id) === String(cours._id)
      );
      return `${cours.titre}: ${prog?.progression || 0}%`;
    }).filter(Boolean);

    // Catalogue court (max 5 cours pour limiter les tokens)
    const catalogueCourt = catalogue
      .slice(0, 5)
      .map(c => `${c.titre} (${c.prix === 0 ? 'Gratuit' : (c.prix || 0) + '€'})`)
      .join(', ');

    let context = `Étudiant: ${studentName}\n`;

    if (coursInscrits.length > 0) {
      context += `Cours et progression: ${coursInscrits.join(', ')}\n`;
    } else {
      context += `Cours inscrits: aucun\n`;
    }

    context += `Catalogue: ${catalogueCourt || 'aucun cours disponible'}`;

    return { context, studentName };

  } catch (err) {
    console.error('buildStudentContext error:', err.message);
    return { context: '', studentName: 'étudiant' };
  }
};

// ── Contrôleur principal ─────────────────────────────────────
exports.chat = async (req, res) => {
  try {
    const { message, history = [] } = req.body;
    const userId = req.user._id;

    if (!message?.trim()) {
      return res.status(400).json({ reply: 'Message vide.', role: 'assistant' });
    }

    // Correction 3 : Détection de langue renforcée
    const langue = isArabic(message) ? 'ar' : 'fr';
    // 1. Récupérer le contexte allégé
    const { context, studentName } = await buildStudentContext(userId);

    const systemPrompt = buildSystemPrompt(context, studentName, langue);

    // Instruction de langue RÉPÉTÉE à la fin du prompt
    // pour que Mistral ne l'oublie pas
    const langueInstruction = langue === 'ar'
      ? '\n\nتذكر: أجب باللغة العربية فقط!'
      : '\n\nRappel: réponds UNIQUEMENT en français!';

    // Limiter à 2 échanges max pour réduire les tokens
    const historyText = history.slice(-2).map(m =>
      langue === 'ar'
        ? `${m.role === 'user' ? 'الطالب' : 'المساعد'}: ${m.content}`
        : `${m.role === 'user' ? 'Q' : 'R'}: ${m.content}`
    ).join('\n');

    const fullPrompt = langue === 'ar'
      ? `${systemPrompt}

=== سجل المحادثة ===
${historyText}

الطالب: ${message}
المساعد:${langueInstruction}`
      : `${systemPrompt}

=== Historique ===
${historyText}

Q: ${message}
R:${langueInstruction}`;

    // Appel Ollama via /api/generate
    const response = await axios.post(
      OLLAMA_URL,
      {
        model: MODEL,
        prompt: fullPrompt,
        stream: false,
        options: {
          temperature: 0.5,
          num_predict: 150,   // Réponses courtes = plus rapide
          num_ctx: 1024,      // Réduit pour éviter le timeout
          top_k: 20,
          top_p: 0.9,
          repeat_penalty: 1.1
        }
      },
      { timeout: 120000 }
    );

    const reply = response.data.response?.trim()
      || (langue === 'ar'
        ? 'عذراً، لم أتمكن من توليد إجابة. يرجى المحاولة مرة أخرى.'
        : 'Je n\'ai pas pu générer une réponse. Veuillez réessayer.');

    res.json({ reply, role: 'assistant', langue });

  } catch (err) {
    console.error('=== ERREUR CHATBOT COMPLÈTE ===');
    console.error('Message:', err.message);
    console.error('Code:', err.code);
    if (err.response) {
      console.error('Ollama response data:', err.response.data);
    }

    const isTimeout = err.code === 'ECONNABORTED' || err.message?.includes('timeout');
    // Message d'erreur selon la langue du message reçu
    const msgLang = isArabic(req.body?.message || '') ? 'ar' : 'fr';
    const friendlyMsg = isTimeout
      ? (msgLang === 'ar'
          ? 'النموذج يستغرق وقتاً طويلاً. يرجى طرح سؤال أقصر.'
          : 'Le modèle IA prend trop de temps. Essayez une question plus courte.')
      : (msgLang === 'ar'
          ? 'خطأ في الخادم. تأكد من أن Ollama يعمل.'
          : 'Erreur serveur. Vérifiez qu\'Ollama est démarré.');

    res.status(500).json({
      reply: friendlyMsg,
      code: err.code
    });
  }
};
