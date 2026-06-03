const mongoose = require('mongoose');

const LiveSessionSchema = new mongoose.Schema({
  courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['active', 'ended'], default: 'active' },
  roomId: { type: String, required: true }, // ID de la visioconférence (Jitsi, WebRTC ou Agora)
  startedAt: { type: Date, default: Date.now },
  endedAt: { type: Date }
});

module.exports = mongoose.model('LiveSession', LiveSessionSchema);