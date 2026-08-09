const mongoose = require('mongoose');

const activityLogSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false,
    default: null
  },
  action: {
    type: String,
    required: [true, 'El tipo de acción es obligatorio'],
    trim: true
  },
  description: {
    type: String,
    required: [true, 'La descripción de la acción es obligatoria'],
    trim: true
  },
  ipAddress: {
    type: String,
    default: ''
  },
  userAgent: {
    type: String,
    default: ''
  },
  createdAt: {
    type: Date,
    required: true,
    default: Date.now
  }
});

// Índice en el usuario responsable de la acción
activityLogSchema.index({ user: 1 });
// TTL Index: Autolimpieza de logs viejos de más de 180 días (6 meses) para conservar almacenamiento
activityLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 15552000 });

module.exports = mongoose.model('ActivityLog', activityLogSchema);
