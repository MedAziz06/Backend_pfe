const express = require("express");
const router = express.Router();
const { protect } = require("../middlewares/authMiddleware");
const isAdmin = require("../middlewares/isAdmin");
const {
  getCourseMessages,
  deleteMessage,
  getBlockedUsers,
  blockUser,
  unblockUser,
} = require("../controllers/moderationController");

// Toutes les routes nécessitent d'être connecté ET admin
router.use(protect, isAdmin);

// Messages d'un cours (avec option afficher supprimés)
router.get("/:courseId/messages", getCourseMessages);

// Supprimer un message
router.delete("/messages/:messageId", deleteMessage);

// Gestion des utilisateurs bloqués
router.get("/blocked", getBlockedUsers);
router.post("/block/:userId", blockUser);
router.delete("/block/:userId", unblockUser);

module.exports = router;