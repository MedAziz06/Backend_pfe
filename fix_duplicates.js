require('dotenv').config();
const mongoose = require('mongoose');
const Progression = require('./models/Progression');
const Inscription = require('./models/Inscription');
const connectDB = require('./config/db');

(async () => {
    try {
        await connectDB();
        console.log("Cleaning up duplicate Progressions...");
        const progAgg = await Progression.aggregate([
            { $group: { _id: { etudiant_id: "$etudiant_id", cours_id: "$cours_id" }, count: { $sum: 1 }, docs: { $push: "$$ROOT" } } },
            { $match: { count: { $gt: 1 } } }
        ]);
        for (const group of progAgg) {
            let maxProg = -1;
            let toKeep = null;
            for (const doc of group.docs) {
                if (doc.progression > maxProg) { maxProg = doc.progression; toKeep = doc._id; }
            }
            const toDelete = group.docs.map(d => d._id).filter(id => String(id) !== String(toKeep));
            await Progression.deleteMany({ _id: { $in: toDelete } });
            console.log(`Deleted ${toDelete.length} duplicate progressions for course ${group._id.cours_id}`);
        }

        console.log("Cleaning up duplicate Inscriptions...");
        const insAgg = await Inscription.aggregate([
            { $group: { _id: { etudiant_id: "$etudiant_id", cours_id: "$cours_id" }, count: { $sum: 1 }, docs: { $push: "$$ROOT" } } },
            { $match: { count: { $gt: 1 } } }
        ]);
        for (const group of insAgg) {
            let toKeep = group.docs[0]._id; // Keep the first one
            const toDelete = group.docs.map(d => d._id).filter(id => String(id) !== String(toKeep));
            await Inscription.deleteMany({ _id: { $in: toDelete } });
            console.log(`Deleted ${toDelete.length} duplicate inscriptions for course ${group._id.cours_id}`);
        }

        console.log("Cleanup done.");
        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
})();
