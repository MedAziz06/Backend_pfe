import mongoose from 'mongoose';
import { getCourseDetailsById } from '../services/courseDetailsService.mjs';

export const getCourseById = async (req, res) => {
  try {
    const { id } = req.params;

    // 1. Prevent Mongoose CastError by validating the MongoDB ObjectId format beforehand
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Format d\'ID de cours invalide (Bad Request).'
      });
    }

    const course = await getCourseDetailsById(id);

    // 2. Return a 404 Not Found if the ID is structurally valid but doesn't exist in DB
    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Cours non trouvé (Not Found).'
      });
    }

    // 3. Success Response
    return res.status(200).json({
      success: true,
      data: course
    });

  } catch (error) {
    // Fallback for unexpected CastError
    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Format d\'ID de cours invalide (Bad Request).'
      });
    }

    console.error('Erreur dans getCourseById:', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur serveur interne.',
      error: error.message
    });
  }
};
