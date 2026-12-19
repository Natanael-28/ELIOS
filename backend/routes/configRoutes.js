const express = require('express');
const router = express.Router();
const configController = require('../controllers/configController');
const { protect } = require('../middlewares/authMiddleware');
const { restrictTo } = require('../middlewares/roleMiddleware');

// La configuración se consulta con sesión activa y se modifica solo desde administración
router.use(protect);

/**
 * @route   GET /api/v1/config
 * @desc    Obtener nombre, logo, año académico y color institucional
 */
router.get('/', configController.getConfig);

/**
 * @route   PUT /api/v1/config
 * @desc    Actualizar la configuración institucional de la plataforma
 */
router.put('/', restrictTo('Administrador'), configController.updateConfig);

module.exports = router;
