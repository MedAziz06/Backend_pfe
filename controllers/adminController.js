const { User } = require('../models/User');

// --- GET /api/admin/teachers/pending ---
// Récupère tous les enseignants dont le statut est 'pending'
exports.getPendingTeachers = async (req, res) => {
  try {
    const teachers = await User.find({ role: 'Enseignant', status: 'pending' })
      .select('-mot_de_passe')
      .sort({ createdAt: -1 }); // Les plus récents en premier

    return res.status(200).json({ teachers });
  } catch (error) {
    console.error('Erreur getPendingTeachers:', error);
    return res.status(500).json({ message: error.message });
  }
};

// --- PUT /api/admin/teachers/:id/approve ---
// Approuve un enseignant (change son statut en 'approved')
exports.approveTeacher = async (req, res) => {
  try {
    const teacher = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'Enseignant' },
      { status: 'approved' },
      { new: true }
    ).select('-mot_de_passe');

    if (!teacher) {
      return res.status(404).json({ message: 'Enseignant introuvable.' });
    }

    return res.status(200).json({
      message: `Le compte de ${teacher.nom_complet} a été approuvé.`,
      teacher,
    });
  } catch (error) {
    console.error('Erreur approveTeacher:', error);
    return res.status(500).json({ message: error.message });
  }
};

// --- PUT /api/admin/teachers/:id/reject ---
// Rejette un enseignant (change son statut en 'rejected')
exports.rejectTeacher = async (req, res) => {
  try {
    const teacher = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'Enseignant' },
      { status: 'rejected' },
      { new: true }
    ).select('-mot_de_passe');

    if (!teacher) {
      return res.status(404).json({ message: 'Enseignant introuvable.' });
    }

    return res.status(200).json({
      message: `Le compte de ${teacher.nom_complet} a été refusé.`,
      teacher,
    });
  } catch (error) {
    console.error('Erreur rejectTeacher:', error);
    return res.status(500).json({ message: error.message });
  }
};

// ===============================================
// COURS (CRUD)
// ===============================================
const Course = require('../models/Course'); // Assurez-vous que le chemin est bon

exports.getCourses = async (req, res) => {
  try {
    const courses = await Course.find()
      .populate('enseignant_id', 'nom_complet')
      .sort({ createdAt: -1 });

    // Formatage pour accommoder votre composant (qui attend 'prof' au lieu de 'enseignant_id')
    const formattedCourses = courses.map(course => {
      const obj = course.toObject();
      obj.prof = course.enseignant_id ? course.enseignant_id.nom_complet : 'Non assigné';
      obj.isPublished = obj.status === 'publié';
      return obj;
    });

    return res.status(200).json({ courses: formattedCourses });
  } catch (error) {
    console.error('Erreur getCourses:', error);
    return res.status(500).json({ message: error.message });
  }
};

exports.createCourse = async (req, res) => {
  try {
    const { titre, prof } = req.body;
    
    // Création minimaliste avec des valeurs par défaut pour les champs requis
    const newCourse = new Course({
      titre,
      description: 'Nouvelle description',
      niveau: 'Débutant',
      categorie: 'Générale',
      // On associe l'admin ou on cherche l'enseignant si présent, ici on utilise l'admin connecté pour éviter l'erreur mongoose.
      // Idéalement il faudrait rechercher l'enseignant par son nom "prof"
      enseignant_id: req.user._id,
      status: 'brouillon'
    });

    await newCourse.save();
    return res.status(201).json({ course: newCourse });
  } catch (error) {
    console.error('Erreur createCourse:', error);
    return res.status(500).json({ message: error.message });
  }
};

exports.updateCourse = async (req, res) => {
  try {
    const { titre, prof } = req.body;
    const updated = await Course.findByIdAndUpdate(
      req.params.id,
      { titre },
      { new: true }
    );
    return res.status(200).json({ course: updated });
  } catch (error) {
    console.error('Erreur updateCourse:', error);
    return res.status(500).json({ message: error.message });
  }
};

exports.deleteCourse = async (req, res) => {
  try {
    await Course.findByIdAndDelete(req.params.id);
    return res.status(200).json({ message: 'Cours supprimé' });
  } catch (error) {
    console.error('Erreur deleteCourse:', error);
    return res.status(500).json({ message: error.message });
  }
};

// ===============================================
// ETUDIANTS (CRUD)
// ===============================================

exports.getStudents = async (req, res) => {
  try {
    const students = await User.find({ role: 'Étudiant' })
      .select('-mot_de_passe')
      .sort({ createdAt: -1 });

    // Ajout formatage pour votre front
    const formattedStudents = students.map(s => {
      const obj = s.toObject();
      obj.nom = obj.nom_complet;
      obj.isActive = obj.status === 'approved';
      return obj;
    });

    return res.status(200).json({ students: formattedStudents });
  } catch (error) {
    console.error('Erreur getStudents:', error);
    return res.status(500).json({ message: error.message });
  }
};

exports.createStudent = async (req, res) => {
  try {
    const { nom, email } = req.body;
    
    const newStudent = new User({
      nom_complet: nom || 'Étudiant',
      email,
      mot_de_passe: '123456', // mot de passe par défaut
      role: 'Étudiant',
      status: 'approved'
    });

    // on peut initialiser un enrollment vide plus tard si on veut
    await newStudent.save();
    return res.status(201).json({ student: newStudent });
  } catch (error) {
    console.error('Erreur createStudent:', error);
    return res.status(500).json({ message: error.message });
  }
};

exports.updateStudent = async (req, res) => {
  try {
    const { nom, email } = req.body;
    const updateData = {};
    if (nom) updateData.nom_complet = nom;
    if (email) updateData.email = email;

    const updated = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'Étudiant' },
      updateData,
      { new: true }
    );
    return res.status(200).json({ student: updated });
  } catch (error) {
    console.error('Erreur updateStudent:', error);
    return res.status(500).json({ message: error.message });
  }
};

exports.deleteStudent = async (req, res) => {
  try {
    await User.findOneAndDelete({ _id: req.params.id, role: 'Étudiant' });
    return res.status(200).json({ message: 'Étudiant supprimé' });
  } catch (error) {
    console.error('Erreur deleteStudent:', error);
    return res.status(500).json({ message: error.message });
  }
};
