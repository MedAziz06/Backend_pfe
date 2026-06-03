// ============================================================
// Backend/middlewares/isAdmin.js
// Middleware à utiliser APRÈS authMiddleware.protect
// ============================================================

const isAdmin = (req, res, next) => {
  if (req.user && req.user.role && req.user.role.toLowerCase() === "admin") {
    return next();
  }
  return res.status(403).json({ message: "Accès réservé aux administrateurs." });
};

module.exports = isAdmin;