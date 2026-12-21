const express = require('express');
const router = express.Router();
const courseController = require('../controllers/courseController');
const { protect } = require('../middlewares/authMiddleware');
const { restrictTo } = require('../middlewares/roleMiddleware');

// Todas las operaciones sobre cursos requieren sesión activa
router.use(protect);

/**
 * @route   GET /api/v1/courses
 * @desc    Listar cursos con paginación y filtros por estado, jornada o grado
 *          El docente solo recibe los cursos que tiene asignados
 */
router.get('/', restrictTo('Administrador', 'Docente'), courseController.getCourses);

/**
 * @route   POST /api/v1/courses
 * @desc    Crear un nuevo curso y asignarle un docente
 */
router.post('/', restrictTo('Administrador'), courseController.createCourse);

/**
 * @route   GET /api/v1/courses/:id
 * @desc    Obtener el detalle de un curso con su docente y estudiantes
 */
router.get('/:id', restrictTo('Administrador', 'Docente'), courseController.getCourseById);

/**
 * @route   PUT /api/v1/courses/:id
 * @desc    Actualizar nombre, grado, jornada o docente del curso
 */
router.put('/:id', restrictTo('Administrador'), courseController.updateCourse);

/**
 * @route   PATCH /api/v1/courses/:id/status
 * @desc    Activar o desactivar un curso (eliminación lógica)
 */
router.patch('/:id/status', restrictTo('Administrador'), courseController.setCourseStatus);

/**
 * @route   POST /api/v1/courses/:id/students
 * @desc    Inscribir uno o varios estudiantes en el curso
 */
router.post('/:id/students', restrictTo('Administrador', 'Docente'), courseController.enrollStudents);

/**
 * @route   DELETE /api/v1/courses/:id/students/:studentId
 * @desc    Retirar un estudiante del curso
 */
router.delete(
  '/:id/students/:studentId',
  restrictTo('Administrador', 'Docente'),
  courseController.removeStudent
);

module.exports = router;
