const Institution = require('../models/Institution');
const { logActivity } = require('../utils/activityLogger');

/**
 * Controlador de configuración institucional de ELIOS.
 *
 * La plataforma administra una sola institución, por lo que la colección
 * mantiene un único documento que se crea con valores por defecto la primera
 * vez que se consulta.
 */

/**
 * Obtiene el documento de configuración, creándolo si todavía no existe.
 * @returns {Promise<object>} Documento de la institución
 */
const findOrCreateInstitution = async () => {
  let institution = await Institution.findOne();

  if (!institution) {
    institution = await Institution.create({});
  }

  return institution;
};

/**
 * @desc    Obtener la configuración institucional vigente
 * @route   GET /api/v1/config
 * @access  Privado
 */
const getConfig = async (req, res, next) => {
  try {
    const institution = await findOrCreateInstitution();

    res.status(200).json({
      success: true,
      data: institution
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Actualizar la configuración institucional
 * @route   PUT /api/v1/config
 * @access  Privado (Administrador)
 */
const updateConfig = async (req, res, next) => {
  try {
    const { name, logoUrl, academicYear, themeColor } = req.body;

    const institution = await findOrCreateInstitution();

    if (name !== undefined) institution.name = name;
    if (logoUrl !== undefined) institution.logoUrl = logoUrl;
    if (academicYear !== undefined) institution.academicYear = academicYear;
    if (themeColor !== undefined) institution.themeColor = themeColor;

    await institution.save();

    await logActivity(
      req.user._id,
      'CONFIG_UPDATE',
      `Se actualizó la configuración institucional de "${institution.name}"`,
      req
    );

    res.status(200).json({
      success: true,
      message: 'La configuración institucional ha sido actualizada exitosamente.',
      data: institution
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getConfig,
  updateConfig
};
