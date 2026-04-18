const express = require('express');
const router = express.Router();
const lessonController = require('../controllers/lessonController');

// GET /api/lessons/:id - Fetch a single lesson safely
router.get('/:id', lessonController.getLessonById);

module.exports = router;
