const Report = require("../models/Report");
const Notification = require("../models/Notification");
const { User } = require("../models/User");

// ─── Helper notification temps réel ──────────────────────────────────────────
const pushNotif = async (io, recipientId, data) => {
  try {
    const notif = await Notification.create({ recipient: recipientId, ...data });
    if (io) io.to(`user_${recipientId}`).emit("notification", notif);
  } catch (_) {}
};

// ─── Étendre le modèle Notification pour les nouveaux types ──────────────────
// (ajouter "report_received", "report_reply", "report_resolved" dans Notification.js)

// ════════════════════════════════════════════════════════════════════
//  CÔTÉ UTILISATEUR
// ════════════════════════════════════════════════════════════════════

// POST /api/reports  — Créer un signalement
const createReport = async (req, res) => {
  try {
    const { category, subject, message, relatedCourse, relatedMessage, relatedUser } =
      req.body;
    const io = req.app.get("io");

    if (!category || !subject?.trim() || !message?.trim()) {
      return res.status(400).json({ message: "Catégorie, sujet et message sont requis." });
    }

    const report = await Report.create({
      sender: req.user._id,
      category,
      subject: subject.trim(),
      message: message.trim(),
      relatedCourse: relatedCourse || undefined,
      relatedMessage: relatedMessage || undefined,
      relatedUser: relatedUser || undefined,
      priority: category === "abuse" ? "high" : "medium",
    });

    const populated = await report.populate("sender", "nom_complet email image role");

    // Notifier TOUS les admins
    const admins = await User.find({ role: { $in: ["admin", "Admin"] } }).select("_id").lean();
    for (const admin of admins) {
      await pushNotif(io, admin._id, {
        type: "report_received",
        preview: `${populated.sender.nom_complet || "Utilisateur"} : ${subject.trim().substring(0, 60)}`,
        reportId: report._id,
      });
    }

    res.status(201).json({
      message: "Signalement envoyé. Un administrateur vous répondra sous peu.",
      report: {
        _id: report._id,
        status: report.status,
        createdAt: report.createdAt,
      },
    });
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

// GET /api/reports/mine  — Mes signalements avec leurs réponses
const getMyReports = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;

    const reports = await Report.find({ sender: req.user._id })
      .sort({ updatedAt: -1 })
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit))
      .populate("relatedCourse", "titre")
      .populate("relatedUser", "nom_complet")
      .populate("replies.author", "nom_complet image role")
      .lean();

    const total = await Report.countDocuments({ sender: req.user._id });

    // Transformer les données pour le front qui s'attend à "name" et "avatar"
    const mappedReports = reports.map(r => {
      if (r.relatedCourse) r.relatedCourse.title = r.relatedCourse.titre;
      if (r.relatedUser) r.relatedUser.name = r.relatedUser.nom_complet;
      if (r.replies) {
        r.replies.forEach(reply => {
          if (reply.author) {
            reply.author.name = reply.author.nom_complet;
            reply.author.avatar = reply.author.image;
          }
        });
      }
      return r;
    });

    res.json({ reports: mappedReports, total });
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

// GET /api/reports/:id  — Détail d'un signalement (propriétaire ou admin)
const getReportById = async (req, res) => {
  try {
    const report = await Report.findById(req.params.id)
      .populate("sender", "nom_complet email image role")
      .populate("relatedCourse", "titre")
      .populate("relatedUser", "nom_complet email")
      .populate("replies.author", "nom_complet image role")
      .populate("assignedTo", "nom_complet")
      .lean();

    if (!report) return res.status(404).json({ message: "Signalement introuvable." });

    // Seul le propriétaire ou un admin peut voir
    const isOwner = String(report.sender._id) === String(req.user._id);
    const isAdmin = req.user.role === "Admin" || req.user.role === "admin";
    if (!isOwner && !isAdmin)
      return res.status(403).json({ message: "Accès refusé." });

    // Mapper pour le front
    if (report.sender) {
      report.sender.name = report.sender.nom_complet;
      report.sender.avatar = report.sender.image;
    }
    if (report.relatedCourse) report.relatedCourse.title = report.relatedCourse.titre;
    if (report.relatedUser) report.relatedUser.name = report.relatedUser.nom_complet;
    if (report.assignedTo) report.assignedTo.name = report.assignedTo.nom_complet;
    if (report.replies) {
      report.replies.forEach(reply => {
        if (reply.author) {
          reply.author.name = reply.author.nom_complet;
          reply.author.avatar = reply.author.image;
        }
      });
    }

    res.json(report);
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

// POST /api/reports/:id/reply  — Répondre à un ticket (user ou admin)
const replyToReport = async (req, res) => {
  try {
    const { content } = req.body;
    const io = req.app.get("io");

    if (!content?.trim()) {
      return res.status(400).json({ message: "Le contenu de la réponse est requis." });
    }

    const report = await Report.findById(req.params.id).populate(
      "sender",
      "_id nom_complet"
    );
    if (!report) return res.status(404).json({ message: "Signalement introuvable." });

    const isOwner = String(report.sender._id) === String(req.user._id);
    const isAdmin = req.user.role === "Admin" || req.user.role === "admin";
    if (!isOwner && !isAdmin)
      return res.status(403).json({ message: "Accès refusé." });

    // Ajouter la réponse
    report.replies.push({
      author: req.user._id,
      content: content.trim(),
      isAdmin,
    });

    // Si l'admin répond → passer en "in_progress" si encore open
    if (isAdmin && report.status === "open") {
      report.status = "in_progress";
      report.assignedTo = req.user._id;
    }

    await report.save();

    const updatedReport = await Report.findById(report._id)
      .populate("replies.author", "nom_complet image role")
      .lean();

    const lastReply =
      updatedReport.replies[updatedReport.replies.length - 1];

    if (lastReply.author) {
      lastReply.author.name = lastReply.author.nom_complet;
      lastReply.author.avatar = lastReply.author.image;
    }

    // Notifications croisées
    if (isAdmin) {
      // Admin répond → notifier l'auteur du ticket
      await pushNotif(io, report.sender._id, {
        type: "report_reply",
        preview: `Un administrateur a répondu à votre signalement : "${report.subject}"`,
        reportId: report._id,
      });
    } else {
      // User répond → notifier les admins
      const admins = await User.find({ role: { $in: ["admin", "Admin"] } }).select("_id").lean();
      for (const admin of admins) {
        await pushNotif(io, admin._id, {
          type: "report_reply",
          preview: `${req.user.nom_complet || "Utilisateur"} a répondu au ticket "${report.subject}"`,
          reportId: report._id,
        });
      }
    }

    // Émettre en temps réel à la room du ticket
    if (io) {
      io.to(`report_${report._id}`).emit("reportReply", {
        reportId: report._id,
        reply: lastReply,
        status: report.status,
      });
    }

    res.json({ reply: lastReply, status: report.status });
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

// ════════════════════════════════════════════════════════════════════
//  CÔTÉ ADMIN
// ════════════════════════════════════════════════════════════════════

// GET /api/reports  — Tous les signalements (admin)
const getAllReports = async (req, res) => {
  try {
    const { page = 1, limit = 20, status, category, priority } = req.query;

    const filter = {};
    if (status) filter.status = status;
    if (category) filter.category = category;
    if (priority) filter.priority = priority;

    const reports = await Report.find(filter)
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit))
      .populate("sender", "nom_complet email image role")
      .populate("relatedCourse", "titre")
      .populate("assignedTo", "nom_complet")
      .lean();

    const total = await Report.countDocuments(filter);

    // Stats rapides
    const stats = await Report.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]);

    const mappedReports = reports.map(r => {
      if (r.sender) {
        r.sender.name = r.sender.nom_complet;
        r.sender.avatar = r.sender.image;
      }
      if (r.relatedCourse) r.relatedCourse.title = r.relatedCourse.titre;
      if (r.assignedTo) r.assignedTo.name = r.assignedTo.nom_complet;
      return r;
    });

    res.json({ reports: mappedReports, total, stats });
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

// PATCH /api/reports/:id/status  — Changer statut (admin)
const updateReportStatus = async (req, res) => {
  try {
    const { status, priority } = req.body;
    const io = req.app.get("io");

    const validStatuses = ["open", "in_progress", "resolved", "closed"];
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({ message: "Statut invalide." });
    }

    const report = await Report.findById(req.params.id).populate(
      "sender",
      "_id nom_complet"
    );
    if (!report) return res.status(404).json({ message: "Signalement introuvable." });

    if (status) report.status = status;
    if (priority) report.priority = priority;
    if (status === "resolved") {
      report.resolvedAt = new Date();
      // Notifier l'auteur que son ticket est résolu
      await pushNotif(io, report.sender._id, {
        type: "report_resolved",
        preview: `Votre signalement "${report.subject}" a été marqué comme résolu.`,
        reportId: report._id,
      });
    }

    await report.save();

    // Émettre mise à jour temps réel
    if (io) {
      io.to(`report_${report._id}`).emit("reportUpdated", {
        reportId: report._id,
        status: report.status,
        priority: report.priority,
      });
    }

    res.json({ message: "Signalement mis à jour.", status: report.status });
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur", error: err.message });
  }
};

module.exports = {
  createReport,
  getMyReports,
  getReportById,
  replyToReport,
  getAllReports,
  updateReportStatus,
};