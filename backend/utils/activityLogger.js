const ActivityLog = require('../models/ActivityLog');

/**
 * Registra una actividad de auditoría en la base de datos.
 * @param {string|null} userId - ID del usuario ejecutor (puede ser null para acciones previas a login)
 * @param {string} action - Código identificador del evento (ej: 'USER_CREATE')
 * @param {string} description - Explicación legible del evento
 * @param {object} req - Objeto de solicitud de Express (opcional, para extraer IP y UserAgent)
 */
const logActivity = async (userId, action, description, req = null) => {
  try {
    let ipAddress = '';
    let userAgent = '';

    if (req) {
      // Extraer IP de forma segura considerando proxies de nube (como Render/Heroku)
      ipAddress = req.headers['x-forwarded-for'] || req.ip || req.socket.remoteAddress || '';
      // Si la dirección IP contiene múltiples valores separados por comas (debido a proxies), tomar el primero
      if (ipAddress.includes(',')) {
        ipAddress = ipAddress.split(',')[0].trim();
      }
      userAgent = req.headers['user-agent'] || '';
    }

    await ActivityLog.create({
      user: userId || null,
      action,
      description,
      ipAddress,
      userAgent
    });
  } catch (error) {
    // Se captura el error para evitar que un fallo en la escritura de logs interrumpa el flujo del usuario
    console.error(`[ActivityLog Error] Fallo al registrar actividad: ${error.message}`);
  }
};

module.exports = {
  logActivity
};
