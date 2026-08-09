const jwt = require('jsonwebtoken');

/**
 * Genera un token JWT firmado.
 * @param {string} id - ID del usuario a codificar
 * @returns {string} Token firmado
 */
const generateToken = (id) => {
  return jwt.sign(
    { id }, 
    process.env.JWT_SECRET || 'clave_secreta_fallback', 
    { expiresIn: process.env.JWT_EXPIRE || '30d' }
  );
};

module.exports = generateToken;
