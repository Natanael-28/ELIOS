// Middleware para restringir accesos según el rol de usuario en ELIOS
const restrictTo = (...allowedRoles) => {
  return (req, res, next) => {
    // Se asume que req.user ya está poblado por el authMiddleware (protect)
    if (!req.user) {
      res.status(500);
      return next(new Error('Error de configuración del servidor. Falta autenticación previa.'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403);
      return next(new Error(`Permisos insuficientes. Su rol de [${req.user.role}] no está autorizado para acceder a este recurso.`));
    }

    next();
  };
};

module.exports = {
  restrictTo
};
