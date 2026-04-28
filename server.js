require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path'); // 1. On importe path
const fs = require('fs');    // Pour vérifier l'existence du dossier
const connectDB = require('./config/db');
const userRoutes = require('./routes/userRoutes');
const courseRoutes = require('./routes/courseRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const { errorHandler } = require('./middlewares/errorMiddleware');
const app = express();
const enrollmentRoutes = require('./routes/enrollmentRoutes');
const aiRoutes = require('./routes/aiRoutes');
const lessonRoutes = require('./routes/lessonRoutes');
const adminRoutes = require('./routes/adminRoutes');
const certificateRoutes = require('./routes/certificateRoutes');
const inscriptionRoutes = require('./routes/inscriptionRoutes');

// --- SÉCURITÉ DOSSIER UPLOADS ---
// On vérifie si le dossier 'uploads' existe, sinon on le crée au démarrage
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir);
}

// --- MIDDLEWARES ---
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
); // Sécurité

app.use(
  cors({
    origin: [
      "http://localhost:3000",
      "http://localhost:5173",
      "http://localhost:5174",
    ],
    credentials: true,
  }),
);
app.use(express.json());
// Le middleware d'erreur doit TOUJOURS être le dernier !
app.use(errorHandler);
// 2. SERVIR LES IMAGES STATIQUEMENT
// On rend le dossier "uploads" accessible via http://localhost:5000/uploads/...
app.use(
  '/uploads',
  express.static(uploadDir, {
    setHeaders: (res) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Access-Control-Allow-Origin', '*');
    },
  }),
);

// Connexion BDD
connectDB();

const progressRoutes = require('./routes/progressRoutes');

// Routes
app.use('/api/users', userRoutes);
app.use('/api/courses', courseRoutes)
app.use('/api/analytics', analyticsRoutes);
app.use('/api/enrollments', enrollmentRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/lessons', lessonRoutes);
app.use('/api/admin', adminRoutes); // Gestion admin des candidatures enseignants
app.use('/api/progress', progressRoutes); // Route pour la progression du quiz
app.use('/api/certificates', certificateRoutes); // Certificats des étudiants
app.use('/api/inscriptions', inscriptionRoutes); // Inscriptions (nouveau modèle)

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Serveur lancé sur le port ${PORT}`));