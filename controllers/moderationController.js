const Message = require("../models/Message");
const BlockedUser = require("../models/BlockedUser");
const Notification = require("../models/Notification");
const User = require("../models/User");
const Course = require("../models/Course");

// ─── Helper : émettre une notification via Socket.io ─────────────────────────
// On attache `io` à req via un middleware dans server.js
const pushNotification = async (io, recipientId, notifData) => {
  try {
    const notif = await Notification.create({
      recipient: recipientId,
      ...notifData,
    });
    // Émettre en temps réel si le user est connecté
    if (io) {
      io.to(`user_${recipientId}`).emit("notification", notif);
    }
    return notif;
  } catch (_) {}
};

// ─── GET /api/moderation/:courseId/messages ───────────────────────────────────
// Tous les messages d'un cours (y compris supprimés) — admin only
const getCourseMessages = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { page = 1, limit = 50, showDeleted = "false" } = req.query;

    const filter = { courseId };
    if (showDeleted === "false") filter.deleted = false;

    const messages = await Message.find(filter)
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit))
      .populate("sender", "nom_complet email image role")
      .populate("deletedBy", "nom_complet")
      .lean();

    // Normaliser pour le frontend
    messages.forEach((m) => {
      if (m.sender) {
        m.sender.name = m.sender.nom_complet || "Utilisateur";
        m.sender.avatar = m.sender.image || null;
      }
      if (m.deletedBy) {
        m.deletedBy.name = m.deletedBy.nom_complet || "Admin";
      }
    });

    const total = await Message.countDocuments(filter);

    res.json({ messages: messages.reverse(), total, page: Number(page) });
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

// ─── DELETE /api/moderation/messages/:messageId ───────────────────────────────
// Suppression logique d'un message par un admin
const deleteMessage = async (req, res) => {
  try {
    const { messageId } = req.params;
    const adminId = req.user._id;
    const io = req.app.get("io");

    const message = await Message.findById(messageId).populate(
      "sender",
      "nom_complet"
    );
    if (!message) return res.status(404).json({ message: "Message introuvable." });
    if (message.deleted)
      return res.status(400).json({ message: "Message déjà supprimé." });

    // Suppression logique
    message.deleted = true;
    message.deletedBy = adminId;
    message.deletedAt = new Date();
    await message.save();

    // Récupérer le titre du cours pour la notification
    const course = await Course.findById(message.courseId).select("title").lean();

    // Notifier l'auteur du message supprimé
    await pushNotification(io, message.sender._id, {
      type: "message_deleted",
      courseId: message.courseId,
      messageId: message._id,
      courseTitle: course?.title || "un cours",
      preview: message.content.substring(0, 50),
    });

    // Émettre l'événement Socket.io à la salle du cours
    if (io) {
      io.to(`course_${message.courseId}`).emit("messageDeleted", {
        messageId: message._id,
        courseId: message.courseId,
      });
    }

    res.json({ message: "Message supprimé avec succès.", messageId });
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

// ─── GET /api/moderation/blocked ──────────────────────────────────────────────
// Liste des utilisateurs bloqués
const getBlockedUsers = async (req, res) => {
  try {
    const blocked = await BlockedUser.find()
      .populate("userId", "nom_complet email image role")
      .populate("blockedBy", "nom_complet")
      .sort({ createdAt: -1 })
      .lean();
      
    // Normaliser pour le frontend
    blocked.forEach(bu => {
      if (bu.userId) {
        bu.userId.name = bu.userId.nom_complet || "Utilisateur";
        bu.userId.avatar = bu.userId.image || null;
      }
      if (bu.blockedBy) {
        bu.blockedBy.name = bu.blockedBy.nom_complet || "Admin";
      }
    });
      
    res.json(blocked);
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

// ─── POST /api/moderation/block/:userId ───────────────────────────────────────
// Bloquer un utilisateur
const blockUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const { reason } = req.body;
    const adminId = req.user._id;
    const io = req.app.get("io");

    if (String(userId) === String(adminId)) {
      return res.status(400).json({ message: "Vous ne pouvez pas vous bloquer vous-même." });
    }

    const user = await User.findById(userId).select("nom_complet email");
    if (!user) return res.status(404).json({ message: "Utilisateur introuvable." });

    const existing = await BlockedUser.findOne({ userId });
    if (existing)
      return res.status(400).json({ message: "Cet utilisateur est déjà bloqué." });

    await BlockedUser.create({ userId, blockedBy: adminId, reason });

    // Notifier l'utilisateur bloqué
    await pushNotification(io, userId, {
      type: "user_blocked",
      preview: reason || "Comportement inapproprié dans les discussions.",
    });

    // Déconnecter le user du chat en temps réel
    if (io) {
      io.to(`user_${userId}`).emit("accountBlocked", {
        message: "Votre accès aux discussions a été suspendu par un administrateur.",
      });
    }

    res.json({ message: `${user.nom_complet || "L'utilisateur"} a été bloqué avec succès.` });
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

// ─── DELETE /api/moderation/block/:userId ─────────────────────────────────────
// Débloquer un utilisateur
const unblockUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const io = req.app.get("io");

    const blocked = await BlockedUser.findOneAndDelete({ userId });
    if (!blocked)
      return res.status(404).json({ message: "Cet utilisateur n'est pas bloqué." });

    const user = await User.findById(userId).select("nom_complet");

    // Notifier le user débloqué
    await pushNotification(io, userId, {
      type: "user_unblocked",
      preview: "Vous pouvez à nouveau participer aux discussions.",
    });

    if (io) {
      io.to(`user_${userId}`).emit("accountUnblocked", {
        message: "Votre accès aux discussions a été rétabli.",
      });
    }

    res.json({ message: `${user?.nom_complet || "L'utilisateur"} a été débloqué.` });
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

module.exports = {
  getCourseMessages,
  deleteMessage,
  getBlockedUsers,
  blockUser,
  unblockUser,
};