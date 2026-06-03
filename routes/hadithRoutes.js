const express = require('express');
const router = express.Router();
const { getHadithToday, getAllHadiths } = require('../controllers/hadithController');
const { protect } = require('../middlewares/authMiddleware');

// Route to get the daily hadith (protected)
router.get('/today', protect, getHadithToday);

// Route to get all hadiths (protected or public based on requirements, assuming protected)
router.get('/list', protect, getAllHadiths);

module.exports = router;
