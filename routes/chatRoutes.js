const express = require("express");
const router = express.Router();
const { getMessages, getMyChatCourses } = require("../controllers/chatController");
const { protect } = require("../middlewares/authMiddleware");

// GET cours accessibles au chat pour l'utilisateur courant
router.get("/my-courses", protect, getMyChatCourses);

// GET historique des messages d'un cours (authentifié)
router.get("/:courseId/messages", protect, getMessages);

module.exports = router;