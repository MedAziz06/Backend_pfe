const express = require('express');
const router = express.Router();
const { startLive, endLive } = require('../controllers/liveController');
const { protect } = require('../middlewares/authMiddleware'); 

router.post('/start', protect, startLive);
router.put('/end/:liveId', protect, endLive);

module.exports = router;