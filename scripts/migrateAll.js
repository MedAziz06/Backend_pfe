const mongoose = require('mongoose');
require('dotenv').config();

async function migrate() {
  await mongoose.connect(process.env.MONGO_URI);
  const db = mongoose.connection.db;

  // 1. Lire TOUS les documents de l'ancienne collection
  const oldEnrollments = await db.collection('enrollments').find({}).toArray();
  console.log(`Trouvé ${oldEnrollments.length} enrollments à migrer`);

  let inscriptionsCreees = 0;
  let progressionsMigrees = 0;
  let erreurs = 0;

  for (const doc of oldEnrollments) {
    // Normaliser les champs (les noms peuvent varier)
    const etudiantId = doc.etudiant_id || doc.userId || doc.student_id;
    const coursId    = doc.cours_id    || doc.courseId  || doc.course_id;

    if (!etudiantId || !coursId) {
      console.warn('Document ignoré (champs manquants):', doc._id);
      erreurs++;
      continue;
    }

    try {
      // ── Créer Inscription ──────────────────────────────────
      await db.collection('inscriptions').updateOne(
        { etudiant_id: etudiantId, cours_id: coursId },
        {
          $setOnInsert: {
            etudiant_id: etudiantId,
            cours_id: coursId,
            statut: 'active',
            inscritLe: doc.createdAt || new Date(),
            updatedAt: doc.updatedAt || new Date()
          }
        },
        { upsert: true }
      );
      inscriptionsCreees++;

      // ── Migrer Progression (avec toutes les données) ───────
      await db.collection('progressions').updateOne(
        { etudiant_id: etudiantId, cours_id: coursId },
        {
          $setOnInsert: {
            etudiant_id: etudiantId,
            cours_id: coursId,
            progression: doc.progress || doc.progression || 0,
            lessonsProgress: doc.lessonsProgress || [],
            quizResults: doc.quizResults || [],
            createdAt: doc.createdAt || new Date(),
            updatedAt: doc.updatedAt || new Date()
          }
        },
        { upsert: true }
      );
      progressionsMigrees++;

    } catch (err) {
      console.error('Erreur migration doc', doc._id, ':', err.message);
      erreurs++;
    }
  }

  console.log(`✅ Inscriptions créées : ${inscriptionsCreees}`);
  console.log(`✅ Progressions migrées : ${progressionsMigrees}`);
  console.log(`❌ Erreurs : ${erreurs}`);
  
  await mongoose.disconnect();
}

migrate();
