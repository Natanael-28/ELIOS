const express = require('express');
const router = express.Router();
const reportController = require('../controllers/reportController');
const { protect } = require('../middlewares/authMiddleware');
const { restrictTo } = require('../middlewares/roleMiddleware');

// Los reportes solo están disponibles para los perfiles con capacidad de análisis
router.use(protect);

/**
 * @route   GET /api/v1/reports/overview
 * @desc    Indicadores globales de usuarios, encuestas, cursos y respuestas
 */
router.get('/overview', restrictTo('Administrador'), reportController.getOverview);

/**
 * @route   GET /api/v1/reports/surveys/:surveyId
 * @desc    Reporte estadístico de una encuesta con participación y desglose
 *          por pregunta según su tipo
 */
router.get(
  '/surveys/:surveyId',
  restrictTo('Administrador', 'Docente'),
  reportController.getSurveyReport
);

/**
 * @route   GET /api/v1/reports/surveys/:surveyId/pending
 * @desc    Estudiantes convocados que todavía no han respondido la encuesta
 */
router.get(
  '/surveys/:surveyId/pending',
  restrictTo('Administrador', 'Docente'),
  reportController.getPendingStudents
);

module.exports = router;
