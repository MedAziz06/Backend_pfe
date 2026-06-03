// ============================================================
// FICHIER DE REMPLACEMENT COMPLET : Backend/sockets/chatSocket.js
// Ajoute : vérification blocage, suppression temps réel,
//          rooms personnelles user_<id>, notifications new_message
// ============================================================

const jwt = require("jsonwebtoken");
const { User } = require("../models/User");
const Message = require("../models/Message");
const Notification = require("../models/Notification");
const Inscription = require("../models/Inscription");
const BlockedUser = require("../models/BlockedUser");
const Course = require("../models/Course");

const initChatSocket = (io) => {
  // ─── Middleware d'authentification Socket.io ─────────────────────────────
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.split(" ")[1];

      if (!token) return next(new Error("Token manquant"));

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select("-mot_de_passe");
      if (!user) return next(new Error("Utilisateur introuvable"));

      socket.user = user;
      socket.userName = user.nom_complet || "Utilisateur";
      socket.userAvatar = user.image || null;
      next();
    } catch (err) {
      next(new Error("Token invalide"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.user;
    const userName = socket.userName;
    const userAvatar = socket.userAvatar;

    // ── Room personnelle pour les notifications push ──────────────────────
    socket.join(`user_${user._id}`);

    // ── Rejoindre la salle d'un cours ────────────────────────────────────
    socket.on("joinCourse", async ({ courseId }) => {
      try {
        const blocked = await BlockedUser.findOne({ userId: user._id });
        if (blocked) {
          socket.emit("accountBlocked", {
            message: "Votre accès aux discussions a été suspendu.",
          });
          return;
        }

        const inscription = await Inscription.findOne({
          etudiant_id: user._id,
          cours_id: courseId,
        });
        const course = await Course.findById(courseId);
        const isInstructor =
          course && String(course.enseignant_id) === String(user._id);
        const isAdmin = user.role === "Admin" || user.role === "admin";

        if (!inscription && !isInstructor && !isAdmin) {
          socket.emit("error", {
            message: "Accès refusé : vous n'êtes pas inscrit à ce cours.",
          });
          return;
        }

        const room = `course_${courseId}`;
        socket.join(room);
        socket.currentRoom = room;
        socket.currentCourseId = courseId;

        socket.to(room).emit("userJoined", {
          userId: user._id,
          name: userName,
          avatar: userAvatar,
        });

        socket.emit("joinedCourse", { courseId, room });
      } catch (err) {
        socket.emit("error", { message: "Erreur lors de la connexion au cours." });
      }
    });

    // ── Envoyer un message ───────────────────────────────────────────────
    socket.on("sendMessage", async ({ courseId, content }) => {
      try {
        if (!content || content.trim().length === 0) return;
        if (content.length > 2000) {
          socket.emit("error", { message: "Message trop long (max 2000 caractères)." });
          return;
        }

        const blocked = await BlockedUser.findOne({ userId: user._id });
        if (blocked) {
          socket.emit("accountBlocked", {
            message: "Vous ne pouvez pas envoyer de messages, votre compte est suspendu.",
          });
          return;
        }

        const room = `course_${courseId}`;
        if (!socket.rooms.has(room)) {
          socket.emit("error", { message: "Vous n'avez pas rejoint ce cours." });
          return;
        }

        const message = await Message.create({
          courseId,
          sender: user._id,
          content: content.trim(),
        });

        const populated = await message.populate("sender", "nom_complet image role");

        io.to(room).emit("newMessage", {
          _id: populated._id,
          content: populated.content,
          sender: {
            _id: populated.sender._id,
            name: populated.sender.nom_complet || "Utilisateur",
            avatar: populated.sender.image || null,
            role: populated.sender.role,
          },
          courseId,
          createdAt: populated.createdAt,
        });

        // ── Notifications pour les membres absents ───────────────────────
        const course = await Course.findById(courseId).select("titre enseignant_id").lean();
        const inscriptions = await Inscription.find({ cours_id: courseId })
          .select("etudiant_id")
          .lean();

        const allMembers = [
          ...inscriptions.map((e) => String(e.etudiant_id)),
          course?.enseignant_id ? String(course.enseignant_id) : null,
        ].filter((id) => id && id !== "undefined" && id !== "null" && id !== String(user._id));

        const socketsInRoom = await io.in(room).fetchSockets();
        const activeUserIds = socketsInRoom.map((s) => String(s.user?._id));
        const absentMembers = allMembers.filter((id) => !activeUserIds.includes(id));

        const notifData = {
          type: "new_message",
          courseId,
          messageId: message._id,
          senderName: userName,
          senderAvatar: userAvatar,
          courseTitle: course?.titre || "Cours",
          preview: content.trim().substring(0, 60),
        };

        for (const recipientId of absentMembers) {
          try {
            const notif = await Notification.create({ recipient: recipientId, ...notifData });
            io.to(`user_${recipientId}`).emit("notification", notif);
          } catch (_) {}
        }
      } catch (err) {
        socket.emit("error", { message: "Erreur lors de l'envoi du message." });
      }
    });

    // ── Indicateur de frappe ──────────────────────────────────────────────
    socket.on("typing", ({ courseId }) => {
      socket.to(`course_${courseId}`).emit("userTyping", { userId: user._id, name: userName });
    });

    socket.on("stopTyping", ({ courseId }) => {
      socket.to(`course_${courseId}`).emit("userStoppedTyping", { userId: user._id });
    });

    // ── Quitter / déconnexion ─────────────────────────────────────────────
    socket.on("leaveCourse", ({ courseId }) => {
      const room = `course_${courseId}`;
      socket.leave(room);
      socket.to(room).emit("userLeft", { userId: user._id, name: userName });
    });

    socket.on("disconnect", () => {
      if (socket.currentRoom) {
        socket.to(socket.currentRoom).emit("userLeft", { userId: user._id, name: userName });
      }
    });
  });
};

module.exports = initChatSocket;
