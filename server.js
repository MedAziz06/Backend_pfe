require('dotenv').config();
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const initChatSocket = require("./sockets/chatSocket");
const cors = require('cors');
const helmet = require('helmet');
const path = require('path'); // 1. On importe path
const fs = require('fs');    // Pour vérifier l'existence du dossier
const connectDB = require('./config/db');
const { getClientUrl } = require('./config/appUrls');
const userRoutes = require('./routes/userRoutes');
const courseRoutes = require('./routes/courseRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const { errorHandler } = require('./middlewares/errorMiddleware');
const app = express();
const server = http.createServer(app);
const configuredOrigins = (process.env.CLIENT_URLS || process.env.CLIENT_URL || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const allowedOrigins = Array.from(new Set([
  "http://localhost:3000",
  getClientUrl(),
  "http://localhost:5174",
  ...configuredOrigins,
]));

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  },
});
initChatSocket(io);
app.set("io", io); // Rendre io accessible dans les contrôleurs via req.app.get("io")
const enrollmentRoutes = require('./routes/enrollmentRoutes');
const aiRoutes = require('./routes/aiRoutes');
const lessonRoutes = require('./routes/lessonRoutes');
const adminRoutes = require('./routes/adminRoutes');
const certificateRoutes = require('./routes/certificateRoutes');
const inscriptionRoutes = require('./routes/inscriptionRoutes');
const paymentRoutes = require('./routes/paymentRoutes');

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
    origin: allowedOrigins,
    credentials: true,
  }),
);
app.use(express.json());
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

app.use('/api/ai', aiRoutes);
app.use('/api/lessons', lessonRoutes);
app.use('/api/admin', adminRoutes); // Gestion admin des candidatures enseignants
app.use('/api/progress', progressRoutes); // Route pour la progression du quiz
app.use('/api/certificates', certificateRoutes); // Certificats des étudiants
app.use('/api/inscriptions', inscriptionRoutes); // Inscriptions (nouveau modèle)
app.use('/api/payment', paymentRoutes); // Paiements Stripe
app.use('/api/chatbot', require('./routes/chatbotRoutes'));
app.use('/api/categories', require('./routes/categoryRoutes'));

const chatRoutes = require("./routes/chatRoutes");
app.use("/api/chat", chatRoutes);

const moderationRoutes = require("./routes/moderationRoutes");
app.use("/api/moderation", moderationRoutes);

const notificationRoutes = require("./routes/notificationRoutes");
app.use("/api/notifications", notificationRoutes);

const reportRoutes = require("./routes/reportRoutes");
app.use("/api/reports", reportRoutes);

const hadithRoutes = require("./routes/hadithRoutes");
app.use("/api/hadith", hadithRoutes);
app.use('/api/live', require('./routes/liveRoutes'));
// ⚠️ Le middleware d'erreur doit TOUJOURS être le DERNIER app.use()
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`🚀 Serveur lancé sur le port ${PORT}`));
