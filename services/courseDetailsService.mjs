import Course from '../models/Course.js';
import mongoose from 'mongoose';

export const getCourseDetailsById = async (courseId) => {
  // Populate the 'enseignant_id' to get 'nom_complet'
  const course = await Course.findById(courseId)
    .populate('enseignant_id', 'nom_complet')
    .populate('avis.etudiant_id', 'nom_complet nom email')
    .lean();

  if (!course) {
    return null;
  }

  // Extract first name and last name from 'nom_complet' 
  // since the current User model defines only 'nom_complet'.
  let firstName = '';
  let lastName = '';

  if (course.enseignant_id && course.enseignant_id.nom_complet) {
    const parts = course.enseignant_id.nom_complet.split(' ');
    firstName = parts[0] || '';
    lastName = parts.slice(1).join(' ') || '';
  }

  // Fetch actual saved lessons representing the actual programme
  const fetchedLessons = await mongoose.model('Lesson').find({ cours_id: courseId }).sort({ ordre: 1 }).lean();

  const programme = fetchedLessons.map((l, index) => ({
    title: l.titre || `Module ${index + 1}`,
    lessons: [
      {
        _id: l._id,
        title: `Leçon principale - ${l.titre || 'Général'}`,
        videos: (l.videos || []).length,
        duration: l.duree || "Non spécifié"
      }
    ]
  }));

  // Return formatted course data
  return {
    ...course,
    programme,
    enseignant: {
      firstName,
      lastName
    }
  };
};
