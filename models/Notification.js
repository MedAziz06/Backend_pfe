const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        "new_message",
        "message_deleted",
        "user_blocked",
        "user_unblocked",
        "report_received",
        "report_reply",
        "report_resolved",
      ],
      required: true,
    },
    // Données contextuelles selon le type
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
    },
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
    },
    reportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Report",
    },
    senderName: {
      type: String,
    },
    senderAvatar: {
      type: String,
    },
    courseTitle: {
      type: String,
    },
    preview: {
      // Extrait du message (50 premiers caractères)
      type: String,
    },
    read: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// Index pour récupérer rapidement les notifs non lues d'un user
notificationSchema.index({ recipient: 1, read: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);