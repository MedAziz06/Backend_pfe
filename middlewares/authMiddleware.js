const jwt = require("jsonwebtoken");
const { User } = require("../models/User");

exports.protect = async (req, res, next) => {
  let token;

  // 1. Vérifier si le token est présent
  if (req.headers.authorization && req.headers.authorization.startsWith("Bearer")) {
    try {
      token = req.headers.authorization.split(" ")[1];

      // Si le front envoie littéralement "null" ou "undefined", on bloque proprement
      if (!token || token === 'null' || token === 'undefined') {
        return res.status(401).json({ message: "Accès non autorisé, token invalide" });
      }

      if (!process.env.JWT_SECRET) {
        console.error("JWT_SECRET manquant dans les variables d'environnement");
        return res.status(500).json({ message: "Erreur de configuration du serveur (JWT_SECRET manquant)" });
      }

      // 2. Vérifier le token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // 3. Récupérer l'utilisateur
      req.user = await User.findById(decoded.id).select("-mdp");

      if (!req.user) {
        return res.status(401).json({ message: "Utilisateur n'existe plus" });
      }

      // 4. TRÈS IMPORTANT : Passer au middleware suivant
      return next(); 

    } catch (error) {
      console.error("Erreur JWT:", error.message);
      return res.status(401).json({ message: "Token invalide ou expiré" });
    }
  }

  // 5. Si aucun token n'a été trouvé du tout
  if (!token) {
    return res.status(401).json({ message: "Accès non autorisé, pas de token" });
  }
};

// 🔒 Middleware des rôles
exports.authorizeRoles = (...roles) => {
  return (req, res, next) => {
    const normalizeRole = (value) =>
      (value || '')
        .toString()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

    const userRole = normalizeRole(req.user?.role);
    const allowedRoles = roles.map(normalizeRole);

    // Si l'utilisateur n'a pas le bon rôle, on s'arrête ici
    if (!req.user || !allowedRoles.includes(userRole)) {
      return res.status(403).json({
        message: `Le rôle ${req.user?.role || 'Inconnu'} n'est pas autorisé.`
      });
    }
    // Si c'est bon, on passe à la suite
    next();
  };
};