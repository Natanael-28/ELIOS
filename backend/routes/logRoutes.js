const express = require('express');
const router = express.Router();
const logController = require('../controllers/logController');
const { protect } = require('../middlewares/authMiddleware');
const { restrictTo } = require('../middlewares/roleMiddleware');

// Proteger todas las rutas y restringirlas a Administradores
router.use(protect);
router.use(restrictTo('Administrador'));

/**
 * @route   GET /api/v1/logs
 * @desc    Obtener bitácora de auditoría de actividades
 */
router.get('/', logController.getLogs);

module.exports = router;
