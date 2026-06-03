require('dotenv').config();
const mongoose = require('mongoose');

mongoose.connect(process.env.MONGO_URI).then(async () => {
  const db = mongoose.connection.db;
  const lessons = await db.collection('lessons').find({}).toArray();
  const flashcards = await db.collection('flashcards').find({}).toArray();

  const lessonIds = new Set(lessons.map(l => l._id.toString()));

  // Identifier les flashcards orphelines (lecon_id inexistant)
  const orphaned = flashcards.filter(f => !lessonIds.has(f.lecon_id.toString()));
  const valid = flashcards.filter(f => lessonIds.has(f.lecon_id.toString()));

  console.log(`Total flashcards: ${flashcards.length}`);
  console.log(`Flashcards valides (lecon_id existe): ${valid.length}`);
  console.log(`Flashcards orphelines (lecon_id inexistant): ${orphaned.length}`);

  if (orphaned.length > 0) {
    console.log('\nFlashcards orphelines à supprimer:');
    orphaned.forEach(f => console.log(`  - ID: ${f._id}, lecon_id: ${f.lecon_id}`));

    const orphanedIds = orphaned.map(f => f._id);
    const result = await db.collection('flashcards').deleteMany({ _id: { $in: orphanedIds } });
    console.log(`\n✅ ${result.deletedCount} flashcards orphelines supprimées.`);
  } else {
    console.log('\n✅ Aucune flashcard orpheline trouvée.');
  }

  console.log('\n=== État final ===');
  const remaining = await db.collection('flashcards').find({}).toArray();
  console.log(`Flashcards restantes: ${remaining.length}`);
  remaining.forEach(f => console.log(`  - lecon_id: ${f.lecon_id}, cartes: ${f.cartes?.length}`));

  process.exit(0);
});
