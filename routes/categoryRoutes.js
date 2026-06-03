const express = require('express');
const router = express.Router();
const { 
    getAllCategoriesAdmin, 
    getActiveCategories, 
    createCategory, 
    toggleCategoryStatus, 
    deleteCategory 
} = require('../controllers/categoryController');
const { protect, authorizeRoles } = require('../middlewares/authMiddleware');

// Route publique (ou pour tous les utilisateurs connectés) : récupérer les catégories actives
router.get('/', getActiveCategories);

// Routes protégées pour l'Admin
router.use(protect);
router.use(authorizeRoles('Admin'));

router.get('/admin', getAllCategoriesAdmin);
router.post('/', createCategory);
router.patch('/:id/toggle', toggleCategoryStatus);
router.delete('/:id', deleteCategory);

module.exports = router;
