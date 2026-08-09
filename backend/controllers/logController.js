const ActivityLog = require('../models/ActivityLog');

/**
 * @desc    Obtener listado de registros de actividad del sistema
 * @route   GET /api/v1/logs
 * @access  Privado (Administrador)
 */
const getLogs = async (req, res, next) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const parsedLimit = parseInt(limit);

    const logs = await ActivityLog.find()
      .populate('user', 'name email')
      .sort('-createdAt')
      .skip(skip)
      .limit(parsedLimit);

    const totalLogs = await ActivityLog.countDocuments();

    res.status(200).json({
      success: true,
      data: logs,
      pagination: {
        totalItems: totalLogs,
        totalPages: Math.ceil(totalLogs / parsedLimit),
        currentPage: parseInt(page),
        limit: parsedLimit
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getLogs
};
