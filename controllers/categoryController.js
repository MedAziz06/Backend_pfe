const Category = require('../models/Category');

const INITIAL_CATEGORIES = ['Tajwid', 'Fiqh', 'Sira', 'Tafsir', 'Langue', 'Aqida'];

const initCategories = async () => {
    try {
        const count = await Category.countDocuments();
        if (count === 0) {
            const categoriesToInsert = INITIAL_CATEGORIES.map(nom => ({ nom, active: true }));
            await Category.insertMany(categoriesToInsert);
            console.log("Catégories initialisées avec succès !");
        }
    } catch (error) {
        console.error("Erreur lors de l'initialisation des catégories :", error);
    }
};

// Récupérer toutes les catégories (pour l'admin)
const getAllCategoriesAdmin = async (req, res) => {
    try {
        await initCategories();
        const categories = await Category.find({}).sort({ nom: 1 });
        res.status(200).json(categories);
    } catch (error) {
        res.status(500).json({ message: "Erreur lors de la récupération des catégories", error: error.message });
    }
};

// Récupérer les catégories actives (public)
const getActiveCategories = async (req, res) => {
    try {
        await initCategories();
        const categories = await Category.find({ active: true }).sort({ nom: 1 });
        res.status(200).json(categories);
    } catch (error) {
        res.status(500).json({ message: "Erreur lors de la récupération des catégories", error: error.message });
    }
};

const createCategory = async (req, res) => {
    try {
        const { nom } = req.body;
        if (!nom) return res.status(400).json({ message: "Le nom de la catégorie est requis" });

        const existing = await Category.findOne({ nom: new RegExp(`^${nom}$`, 'i') });
        if (existing) {
            return res.status(400).json({ message: "Cette catégorie existe déjà" });
        }

        const newCategory = new Category({ nom });
        await newCategory.save();
        res.status(201).json(newCategory);
    } catch (error) {
        res.status(500).json({ message: "Erreur lors de la création", error: error.message });
    }
};

const toggleCategoryStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const category = await Category.findById(id);
        
        if (!category) return res.status(404).json({ message: "Catégorie non trouvée" });

        category.active = !category.active;
        await category.save();

        res.status(200).json(category);
    } catch (error) {
        res.status(500).json({ message: "Erreur lors de la mise à jour", error: error.message });
    }
};

const deleteCategory = async (req, res) => {
    try {
        const { id } = req.params;
        const category = await Category.findByIdAndDelete(id);
        
        if (!category) return res.status(404).json({ message: "Catégorie non trouvée" });

        res.status(200).json({ message: "Catégorie supprimée avec succès" });
    } catch (error) {
        res.status(500).json({ message: "Erreur lors de la suppression", error: error.message });
    }
};

module.exports = {
    getAllCategoriesAdmin,
    getActiveCategories,
    createCategory,
    toggleCategoryStatus,
    deleteCategory
};
