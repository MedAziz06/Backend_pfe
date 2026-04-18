const express = require('express');
const router = express.Router();
const { protect } = require('../middlewares/authMiddleware');
const {
  getCertificates,
  downloadCertificate,
} = require('../controllers/certificateController');

// @route  GET /api/certificates
// @desc   Liste des certificats + cours en cours de l'étudiant
// @access Private
router.get('/', protect, getCertificates);

// @route  GET /api/certificates/:id/download
// @desc   Télécharger le PDF d'un certificat
// @access Private
router.get('/:id/download', protect, downloadCertificate);

module.exports = router;
