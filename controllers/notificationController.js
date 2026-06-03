const Notification = require("../models/Notification");

// ─── GET /api/notifications ───────────────────────────────────────────────────
// Récupérer les notifications de l'utilisateur connecté
const getNotifications = async (req, res) => {
  try {
    const userId = req.user._id;
    const { page = 1, limit = 20, unreadOnly = "false" } = req.query;

    const filter = { recipient: userId };
    if (unreadOnly === "true") filter.read = false;

    const notifications = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit))
      .lean();

    const unreadCount = await Notification.countDocuments({
      recipient: userId,
      read: false,
    });

    res.json({ notifications, unreadCount });
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

// ─── PATCH /api/notifications/read ───────────────────────────────────────────
// Marquer toutes les notifications comme lues
const markAllRead = async (req, res) => {
  try {
    await Notification.updateMany(
      { recipient: req.user._id, read: false },
      { read: true }
    );
    res.json({ message: "Toutes les notifications marquées comme lues." });
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

// ─── PATCH /api/notifications/:id/read ───────────────────────────────────────
// Marquer une notification comme lue
const markOneRead = async (req, res) => {
  try {
    const notif = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipient: req.user._id },
      { read: true },
      { new: true }
    );
    if (!notif) return res.status(404).json({ message: "Notification introuvable." });
    res.json(notif);
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

// ─── DELETE /api/notifications ────────────────────────────────────────────────
// Effacer toutes les notifications lues
const clearRead = async (req, res) => {
  try {
    await Notification.deleteMany({ recipient: req.user._id, read: true });
    res.json({ message: "Notifications lues supprimées." });
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

module.exports = { getNotifications, markAllRead, markOneRead, clearRead };