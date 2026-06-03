const express = require("express");
const router = express.Router();
const { protect } = require("../middlewares/authMiddleware");
const isAdmin = require("../middlewares/isAdmin");
const {
  createReport,
  getMyReports,
  getReportById,
  replyToReport,
  getAllReports,
  updateReportStatus,
} = require("../controllers/reportController");

// ── Routes utilisateur (connecté) ────────────────────────────────────────────
router.use(protect);

router.post("/", createReport);                     // Créer un signalement
router.get("/mine", getMyReports);                  // Mes signalements
router.get("/:id", getReportById);                  // Détail d'un ticket
router.post("/:id/reply", replyToReport);           // Répondre à un ticket

// ── Routes admin uniquement ───────────────────────────────────────────────────
router.get("/", isAdmin, getAllReports);                          // Tous les tickets
router.patch("/:id/status", isAdmin, updateReportStatus);        // Changer statut/priorité

module.exports = router;