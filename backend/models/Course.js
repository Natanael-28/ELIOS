const mongoose = require('mongoose');

const courseSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'El nombre del curso es obligatorio (Ej: 11-01)'],
    unique: true,
    trim: true
  },
  grado: {
    type: String,
    required: [true, 'El grado al que pertenece el curso es obligatorio']
  },
  jornada: {
    type: String,
    required: [true, 'La jornada es obligatoria'],
    enum: {
      values: ['Mañana', 'Tarde', 'Única'],
      message: '{VALUE} no es una jornada válida'
    }
  },
  teacher: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Un curso debe tener un docente asignado']
  },
  students: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  status: {
    type: Boolean,
    required: true,
    default: true // true = Activo, false = Inactivo (eliminación lógica)
  }
}, { 
  timestamps: true,
  // Virtuales para retornar datos agregados calculados al vuelo
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Índice para búsquedas rápidas por docente
courseSchema.index({ teacher: 1 });
// Índice multikey para verificar de forma ágil en qué curso está inscrito un estudiante
courseSchema.index({ students: 1 });

// Campo virtual para obtener el número de estudiantes inscritos de forma ágil y limpia
courseSchema.virtual('studentCount').get(function() {
  return this.students ? this.students.length : 0;
});

module.exports = mongoose.model('Course', courseSchema);
