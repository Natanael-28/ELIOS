// Middleware global para el manejo centralizado de errores
const errorHandler = (err, req, res, next) => {
  let statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  let message = err.message;
  let errors = null;
  // Intentar parsear el mensaje de error si es un JSON string (validaciones manuales)
  try {
    const parsedErrors = JSON.parse(err.message);
    if (typeof parsedErrors === 'object' && parsedErrors !== null) {
      statusCode = 400;
      message = 'Error de validación en los datos de entrada.';
      errors = parsedErrors;
    }
  } catch (e) {
    // Continuar si no es un JSON string
  }
  // Error de identificación inválida de Mongoose (CastError)
  if (err.name === 'CastError' && err.kind === 'ObjectId') {
    statusCode = 400;
    message = 'Recurso no encontrado. ID inválido.';
  }

  // Error de clave duplicada en MongoDB (ej: correo duplicado)
  if (err.code === 11000) {
    statusCode = 400;
    message = 'Entrada duplicada detectada. El valor ya existe.';
    const field = Object.keys(err.keyValue)[0];
    errors = { [field]: `El campo '${field}' ya se encuentra registrado.` };
  }

  // Error de validación de Mongoose
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Error de validación en los datos de entrada.';
    errors = {};
    Object.keys(err.errors).forEach((key) => {
      errors[key] = err.errors[key].message;
    });
  }

  res.status(statusCode).json({
    success: false,
    message,
    errors,
    stack: process.env.NODE_ENV === 'production' ? null : err.stack
  });
};

module.exports = {
  errorHandler
};
