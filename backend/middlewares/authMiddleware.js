const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { jwtSecret } = require('../config/jwt');

const protect = async (req, res, next) => {
  let token;

  // Verificar la presencia del token Bearer en el encabezado Authorization
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      // Extraer el token del encabezado: "Bearer <token>"
      token = req.headers.authorization.split(' ')[1];

      // Verificar firma y descifrar el token JWT con el mismo secreto de la firma
      const decoded = jwt.verify(token, jwtSecret);

      // Obtener el usuario completo de la base de datos excluyendo la contraseña
      const user = await User.findById(decoded.id);

      if (!user) {
        res.status(401);
        return next(new Error('El usuario asociado a este token ya no existe.'));
      }

      // Verificar si la cuenta está desactivada (eliminación lógica)
      if (!user.status) {
        res.status(401);
        return next(new Error('Su cuenta ha sido desactivada por el administrador.'));
      }

      // Adjuntar el objeto de usuario al request para uso en controladores
      req.user = user;
      next();
    } catch (error) {
      console.error(`[Auth Error] Falló la autenticación del token: ${error.message}`);
      res.status(401);
      return next(new Error('No autorizado. Token inválido o expirado.'));
    }
  }

  if (!token) {
    res.status(401);
    return next(new Error('No autorizado. Falta el token de acceso.'));
  }
};

module.exports = {
  protect
};
