const mongoose = require("mongoose");

const reportSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    // Catégorie du signalement
    category: {
      type: String,
      enum: [
        "abuse",        // Abus / comportement inapproprié
        "bug",          // Problème technique
        "content",      // Contenu du cours problématique
        "payment",      // Problème de paiement
        "other",        // Autre
      ],
      required: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    // Contexte optionnel (cours concerné, message incriminé...)
    relatedCourse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
    },
    relatedMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
    },
    relatedUser: {
      // Utilisateur signalé (si abus)
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    // Statut du ticket
    status: {
      type: String,
      enum: ["open", "in_progress", "resolved", "closed"],
      default: "open",
      index: true,
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high", "urgent"],
      default: "medium",
    },
    // Conversation admin ↔ utilisateur
    replies: [
      {
        author: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        content: {
          type: String,
          required: true,
          trim: true,
          maxlength: 3000,
        },
        isAdmin: {
          type: Boolean,
          default: false,
        },
        createdAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    // Admin qui prend en charge
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    resolvedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

// Index pour les requêtes admin les plus fréquentes
reportSchema.index({ status: 1, createdAt: -1 });
reportSchema.index({ sender: 1, createdAt: -1 });

module.exports = mongoose.model("Report", reportSchema);