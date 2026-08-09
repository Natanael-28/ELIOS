const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'El nombre completo es obligatorio'],
    trim: true
  },
  email: {
    type: String,
    required: [true, 'El correo electrónico es obligatorio'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Por favor ingrese un correo electrónico válido']
  },
  password: {
    type: String,
    required: [true, 'La contraseña es obligatoria'],
    minlength: [8, 'La contraseña debe contener al menos 8 caracteres'],
    select: false // Evita retornar la contraseña en consultas por defecto
  },
  role: {
    type: String,
    required: [true, 'El rol es obligatorio'],
    enum: {
      values: ['Administrador', 'Docente', 'Estudiante'],
      message: '{VALUE} no es un rol válido para el sistema ELIOS'
    },
    default: 'Estudiante'
  },
  status: {
    type: Boolean,
    required: true,
    default: true // true = Activo, false = Inactivo (eliminación lógica)
  },
  avatar: {
    type: String,
    default: '' // Opcional
  }
}, { 
  timestamps: true 
});

// Encriptar la contraseña antes de guardar el documento si se modificó
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Método auxiliar para comparar contraseñas
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);

