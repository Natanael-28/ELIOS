const jwt = require('jsonwebtoken');
const { jwtSecret, jwtExpire } = require('../config/jwt');

/**
 * Genera un token JWT firmado.
 * @param {string} id - ID del usuario a codificar
 * @returns {string} Token firmado
 */
const generateToken = (id) => {
  return jwt.sign(
    { id },
    jwtSecret,
    { expiresIn: jwtExpire }
  );
};

module.exports = generateToken;
