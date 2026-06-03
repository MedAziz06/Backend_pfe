const express = require('express');
const router = express.Router();
const { chat } = require('../controllers/chatbotController');
const { protect } = require('../middlewares/authMiddleware');

// Route protégée — étudiant connecté seulement
router.post('/chat', protect, chat);

module.exports = router;