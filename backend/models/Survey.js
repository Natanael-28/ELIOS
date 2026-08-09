const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema({
  text: {
    type: String,
    required: [true, 'El enunciado de la pregunta es obligatorio'],
    trim: true
  },
  type: {
    type: String,
    required: [true, 'El tipo de pregunta es obligatorio'],
    enum: {
      values: ['opcion_unica', 'opcion_multiple', 'verdadero_falso', 'escala_1_5', 'respuesta_abierta'],
      message: '{VALUE} no es un tipo de pregunta soportado por ELIOS'
    }
  },
  options: [{
    type: String,
    trim: true
  }] // Opciones requeridas solo para opcion_unica u opcion_multiple
});

const surveySchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'El título de la encuesta es obligatorio'],
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  category: {
    type: String,
    required: [true, 'La categoría de la encuesta es obligatoria'],
    trim: true,
    default: 'Liderazgo'
  },
  creator: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'El autor de la encuesta es obligatorio']
  },
  questions: [questionSchema],
  targetCourses: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course'
  }],
  status: {
    type: String,
    required: true,
    enum: {
      values: ['Borrador', 'Programada', 'Activa', 'Finalizada'],
      message: '{VALUE} no es un estado válido de encuesta'
    },
    default: 'Borrador'
  },
  scheduledAt: {
    type: Date
  },
  deadline: {
    type: Date
  },
  isDeleted: {
    type: Boolean,
    required: true,
    default: false // true para eliminación lógica
  }
}, { 
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Índices optimizados
surveySchema.index({ creator: 1 });
surveySchema.index({ isDeleted: 1 });
surveySchema.index({ status: 1, isDeleted: 1 });

// Campo virtual: Cantidad de preguntas
surveySchema.virtual('questionCount').get(function() {
  return this.questions ? this.questions.length : 0;
});

// Campo virtual: Cantidad de cursos asignados
surveySchema.virtual('courseCount').get(function() {
  return this.targetCourses ? this.targetCourses.length : 0;
});

module.exports = mongoose.model('Survey', surveySchema);
