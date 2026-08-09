const mongoose = require('mongoose');

const answerSchema = new mongoose.Schema({
  questionId: {
    type: mongoose.Schema.Types.ObjectId,
    required: [true, 'El identificador de la pregunta es obligatorio']
  },
  value: {
    type: mongoose.Schema.Types.Mixed, // Puede guardar Boolean, Number (escala), String o Array de strings
    required: [true, 'La respuesta de la pregunta no puede estar vacía']
  }
}, { _id: false }); // No crear un ID secundario para cada pregunta dentro del arreglo

const responseSchema = new mongoose.Schema({
  survey: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Survey',
    required: [true, 'La referencia de la encuesta es obligatoria']
  },
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'La referencia del estudiante es obligatoria']
  },
  answers: [answerSchema]
}, { 
  timestamps: true 
});

// Índice compuesto único para garantizar a nivel de base de datos que
// un estudiante solo responda la encuesta una sola vez
responseSchema.index({ survey: 1, student: 1 }, { unique: true });

// Índice simple para optimización de agregación y reportes estadísticos
responseSchema.index({ survey: 1 });

module.exports = mongoose.model('Response', responseSchema);
