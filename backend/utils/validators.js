/**
 * Utilidades de validación de entradas de datos para el backend de ELIOS.
 */

// Validador de formato de correo electrónico
const isValidEmail = (email) => {
  const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
  return emailRegex.test(email);
};

// Middleware para validar datos de creación de usuario
const validateCreateUser = (req, res, next) => {
  const { name, email, password, role } = req.body;
  const errors = {};

  if (!name || name.trim() === '') {
    errors.name = 'El nombre completo es obligatorio.';
  }

  if (!email || email.trim() === '') {
    errors.email = 'El correo electrónico es obligatorio.';
  } else if (!isValidEmail(email)) {
    errors.email = 'El formato del correo electrónico es inválido.';
  }

  if (!password || password.length < 8) {
    errors.password = 'La contraseña es obligatoria y debe tener al menos 8 caracteres.';
  }

  if (!role) {
    errors.role = 'El rol es obligatorio.';
  } else if (!['Administrador', 'Docente', 'Estudiante'].includes(role)) {
    errors.role = 'El rol proporcionado no es válido (Debe ser Administrador, Docente o Estudiante).';
  }

  if (Object.keys(errors).length > 0) {
    res.status(400);
    return next(new Error(JSON.stringify(errors)));
  }

  next();
};

// Middleware para validar datos de actualización de usuario
const validateUpdateUser = (req, res, next) => {
  const { name, email, role } = req.body;
  const errors = {};

  if (name !== undefined && name.trim() === '') {
    errors.name = 'El nombre completo no puede estar vacío.';
  }

  if (email !== undefined) {
    if (email.trim() === '') {
      errors.email = 'El correo electrónico no puede estar vacío.';
    } else if (!isValidEmail(email)) {
      errors.email = 'El formato del correo electrónico es inválido.';
    }
  }

  if (role !== undefined && !['Administrador', 'Docente', 'Estudiante'].includes(role)) {
    errors.role = 'El rol proporcionado no es válido.';
  }

  if (Object.keys(errors).length > 0) {
    res.status(400);
    return next(new Error(JSON.stringify(errors)));
  }

  next();
};

// Middleware para validar cambio de contraseña
const validateChangePassword = (req, res, next) => {
  const { password } = req.body;
  
  if (!password || password.length < 8) {
    res.status(400);
    return next(new Error('La nueva contraseña es obligatoria y debe tener un mínimo de 8 caracteres.'));
  }

  next();
};

module.exports = {
  validateCreateUser,
  validateUpdateUser,
  validateChangePassword
};
