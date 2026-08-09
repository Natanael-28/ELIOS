const mongoose = require('mongoose');

const institutionSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'El nombre de la institución es obligatorio'],
    trim: true,
    default: 'ELIOS Plataforma Educativa'
  },
  logoUrl: {
    type: String,
    trim: true,
    default: ''
  },
  academicYear: {
    type: String,
    required: [true, 'El año académico es obligatorio'],
    default: () => new Date().getFullYear().toString()
  },
  themeColor: {
    type: String,
    required: true,
    default: '#1a73e8', // Azul institucional por defecto (Estilo Google Forms)
    match: [/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, 'Por favor ingrese un color hexadecimal válido']
  }
}, { 
  timestamps: true 
});

module.exports = mongoose.model('Institution', institutionSchema);
