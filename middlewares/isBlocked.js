// ============================================================
// Backend/middlewares/isBlocked.js
// Vérifie qu'un utilisateur n'est pas bloqué avant d'agir
// ============================================================

const BlockedUser = require("../models/BlockedUser");

const isBlocked = async (req, res, next) => {
  try {
    const blocked = await BlockedUser.findOne({ userId: req.user._id });
    if (blocked) {
      return res.status(403).json({
        message: "Votre accès aux discussions a été suspendu par un administrateur.",
        blockedSince: blocked.createdAt,
      });
    }
    next();
  } catch (err) {
    next(err);
  }
};

module.exports = isBlocked;