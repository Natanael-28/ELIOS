const express = require('express');
const router = express.Router();
const surveyController = require('../controllers/surveyController');
const { protect } = require('../middlewares/authMiddleware');
const { restrictTo } = require('../middlewares/roleMiddleware');

// Todas las operaciones sobre encuestas requieren sesión activa
router.use(protect);

/**
 * @route   GET /api/v1/surveys
 * @desc    Listar encuestas según el rol: el administrador ve el catálogo
 *          completo, el docente sus propias encuestas y el estudiante las
 *          encuestas activas dirigidas a sus cursos
 */
router.get('/', surveyController.getSurveys);

/**
 * @route   POST /api/v1/surveys
 * @desc    Crear una nueva encuesta en estado borrador
 */
router.post('/', restrictTo('Administrador', 'Docente'), surveyController.createSurvey);

/**
 * @route   GET /api/v1/surveys/:id
 * @desc    Obtener el detalle de una encuesta con sus preguntas
 */
router.get('/:id', surveyController.getSurveyById);

/**
 * @route   PUT /api/v1/surveys/:id
 * @desc    Actualizar una encuesta; el cuestionario queda bloqueado cuando
 *          la encuesta ya tiene respuestas registradas
 */
router.put('/:id', restrictTo('Administrador', 'Docente'), surveyController.updateSurvey);

/**
 * @route   PATCH /api/v1/surveys/:id/status
 * @desc    Cambiar el estado de publicación (Borrador, Programada, Activa, Finalizada)
 */
router.patch('/:id/status', restrictTo('Administrador', 'Docente'), surveyController.setSurveyStatus);

/**
 * @route   DELETE /api/v1/surveys/:id
 * @desc    Eliminar lógicamente una encuesta
 */
router.delete('/:id', restrictTo('Administrador', 'Docente'), surveyController.deleteSurvey);

module.exports = router;
