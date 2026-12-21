const express = require('express');
const router = express.Router();
const responseController = require('../controllers/responseController');
const { protect } = require('../middlewares/authMiddleware');
const { restrictTo } = require('../middlewares/roleMiddleware');

// Todas las operaciones sobre respuestas requieren sesión activa
router.use(protect);

/**
 * @route   POST /api/v1/responses
 * @desc    Registrar las respuestas de un estudiante a una encuesta activa
 */
router.post('/', restrictTo('Estudiante'), responseController.submitResponse);

/**
 * @route   GET /api/v1/responses/me
 * @desc    Consultar el historial de encuestas respondidas por el estudiante
 */
router.get('/me', restrictTo('Estudiante'), responseController.getMyResponses);

/**
 * @route   GET /api/v1/responses/survey/:surveyId
 * @desc    Listar las respuestas registradas de una encuesta puntual
 */
router.get(
  '/survey/:surveyId',
  restrictTo('Administrador', 'Docente'),
  responseController.getResponsesBySurvey
);

module.exports = router;
