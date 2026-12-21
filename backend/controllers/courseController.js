const Course = require('../models/Course');
const User = require('../models/User');
const { logActivity } = require('../utils/activityLogger');

/**
 * Controlador de cursos de ELIOS.
 *
 * Las validaciones de formato (campos obligatorios, jornadas permitidas) las
 * resuelve el esquema de Mongoose y las traduce el middleware central de
 * errores, por lo que aquí solo se verifican las reglas que dependen de otras
 * colecciones, como la existencia y el rol de los usuarios referenciados.
 */

/**
 * @desc    Obtener listado paginado de cursos
 * @route   GET /api/v1/courses
 * @access  Privado (Administrador, Docente)
 */
const getCourses = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, status, jornada, grado } = req.query;

    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
    const skip = (currentPage - 1) * parsedLimit;

    const filter = {};

    if (status !== undefined && status !== '') {
      filter.status = status === 'true' || status === true;
    }

    if (jornada) {
      filter.jornada = jornada;
    }

    if (grado) {
      filter.grado = grado;
    }

    // Un docente solo puede consultar los cursos que tiene asignados
    if (req.user.role === 'Docente') {
      filter.teacher = req.user._id;
    }

    const [courses, totalCourses] = await Promise.all([
      Course.find(filter)
        .populate('teacher', 'name email')
        .sort('name')
        .skip(skip)
        .limit(parsedLimit),
      Course.countDocuments(filter)
    ]);

    res.status(200).json({
      success: true,
      data: courses,
      pagination: {
        totalItems: totalCourses,
        totalPages: Math.ceil(totalCourses / parsedLimit),
        currentPage,
        limit: parsedLimit
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Obtener el detalle de un curso con su docente y estudiantes
 * @route   GET /api/v1/courses/:id
 * @access  Privado (Administrador, Docente)
 */
const getCourseById = async (req, res, next) => {
  try {
    const course = await Course.findById(req.params.id)
      .populate('teacher', 'name email')
      .populate('students', 'name email status');

    if (!course) {
      res.status(404);
      return next(new Error('El curso solicitado no existe.'));
    }

    // Impedir que un docente consulte cursos ajenos
    if (req.user.role === 'Docente' && course.teacher._id.toString() !== req.user._id.toString()) {
      res.status(403);
      return next(new Error('No tiene permisos para consultar un curso que no tiene asignado.'));
    }

    res.status(200).json({
      success: true,
      data: course
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Crear un nuevo curso
 * @route   POST /api/v1/courses
 * @access  Privado (Administrador)
 */
const createCourse = async (req, res, next) => {
  try {
    const { name, grado, jornada, teacher } = req.body;

    // Verificar que el docente asignado exista y tenga el rol correspondiente
    if (teacher) {
      const assignedTeacher = await User.findById(teacher);

      if (!assignedTeacher) {
        res.status(404);
        return next(new Error('El docente asignado al curso no existe.'));
      }

      if (assignedTeacher.role !== 'Docente') {
        res.status(400);
        return next(new Error('El usuario asignado al curso no tiene el rol de Docente.'));
      }
    }

    const course = await Course.create({ name, grado, jornada, teacher });

    await logActivity(
      req.user._id,
      'COURSE_CREATE',
      `Se creó el curso "${course.name}" de la jornada "${course.jornada}"`,
      req
    );

    res.status(201).json({
      success: true,
      message: 'El curso ha sido creado exitosamente.',
      data: course
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Actualizar los datos de un curso
 * @route   PUT /api/v1/courses/:id
 * @access  Privado (Administrador)
 */
const updateCourse = async (req, res, next) => {
  try {
    const { name, grado, jornada, teacher } = req.body;

    const course = await Course.findById(req.params.id);

    if (!course) {
      res.status(404);
      return next(new Error('El curso que intenta actualizar no existe.'));
    }

    // Validar el nuevo docente solo si el campo viene en la solicitud
    if (teacher !== undefined) {
      const assignedTeacher = await User.findById(teacher);

      if (!assignedTeacher) {
        res.status(404);
        return next(new Error('El docente asignado al curso no existe.'));
      }

      if (assignedTeacher.role !== 'Docente') {
        res.status(400);
        return next(new Error('El usuario asignado al curso no tiene el rol de Docente.'));
      }

      course.teacher = teacher;
    }

    if (name !== undefined) course.name = name;
    if (grado !== undefined) course.grado = grado;
    if (jornada !== undefined) course.jornada = jornada;

    await course.save();

    await logActivity(
      req.user._id,
      'COURSE_UPDATE',
      `Se actualizaron los datos del curso "${course.name}"`,
      req
    );

    res.status(200).json({
      success: true,
      message: 'El curso ha sido actualizado exitosamente.',
      data: course
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Activar o desactivar un curso (eliminación lógica)
 * @route   PATCH /api/v1/courses/:id/status
 * @access  Privado (Administrador)
 */
const setCourseStatus = async (req, res, next) => {
  try {
    const { status } = req.body;

    if (typeof status !== 'boolean') {
      res.status(400);
      return next(new Error('El campo "status" es obligatorio y debe ser un valor booleano.'));
    }

    const course = await Course.findById(req.params.id);

    if (!course) {
      res.status(404);
      return next(new Error('El curso que intenta modificar no existe.'));
    }

    course.status = status;
    await course.save();

    await logActivity(
      req.user._id,
      status ? 'COURSE_ACTIVATE' : 'COURSE_DEACTIVATE',
      `Se ${status ? 'activó' : 'desactivó'} el curso "${course.name}"`,
      req
    );

    res.status(200).json({
      success: true,
      message: `El curso ha sido ${status ? 'activado' : 'desactivado'} exitosamente.`,
      data: course
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Inscribir uno o varios estudiantes en un curso
 * @route   POST /api/v1/courses/:id/students
 * @access  Privado (Administrador, Docente)
 */
const enrollStudents = async (req, res, next) => {
  try {
    const { students } = req.body;

    if (!Array.isArray(students) || students.length === 0) {
      res.status(400);
      return next(new Error('Debe enviar un arreglo "students" con al menos un identificador de estudiante.'));
    }

    const course = await Course.findById(req.params.id);

    if (!course) {
      res.status(404);
      return next(new Error('El curso indicado no existe.'));
    }

    // Un docente solo puede inscribir estudiantes en sus propios cursos
    if (req.user.role === 'Docente' && course.teacher.toString() !== req.user._id.toString()) {
      res.status(403);
      return next(new Error('No tiene permisos para inscribir estudiantes en un curso que no tiene asignado.'));
    }

    // Verificar que todos los identificadores correspondan a estudiantes reales
    const foundStudents = await User.find({ _id: { $in: students }, role: 'Estudiante' });

    if (foundStudents.length !== students.length) {
      res.status(400);
      return next(new Error('Uno o más identificadores enviados no corresponden a usuarios con rol de Estudiante.'));
    }

    // $addToSet evita inscripciones duplicadas dentro del mismo curso
    await Course.updateOne(
      { _id: course._id },
      { $addToSet: { students: { $each: students } } }
    );

    const updatedCourse = await Course.findById(course._id).populate('students', 'name email');

    await logActivity(
      req.user._id,
      'COURSE_ENROLL',
      `Se inscribieron ${foundStudents.length} estudiante(s) en el curso "${course.name}"`,
      req
    );

    res.status(200).json({
      success: true,
      message: 'Los estudiantes han sido inscritos exitosamente.',
      data: updatedCourse
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Retirar un estudiante de un curso
 * @route   DELETE /api/v1/courses/:id/students/:studentId
 * @access  Privado (Administrador, Docente)
 */
const removeStudent = async (req, res, next) => {
  try {
    const { id, studentId } = req.params;

    const course = await Course.findById(id);

    if (!course) {
      res.status(404);
      return next(new Error('El curso indicado no existe.'));
    }

    if (req.user.role === 'Docente' && course.teacher.toString() !== req.user._id.toString()) {
      res.status(403);
      return next(new Error('No tiene permisos para retirar estudiantes de un curso que no tiene asignado.'));
    }

    const isEnrolled = course.students.some((student) => student.toString() === studentId);

    if (!isEnrolled) {
      res.status(404);
      return next(new Error('El estudiante indicado no se encuentra inscrito en este curso.'));
    }

    await Course.updateOne({ _id: course._id }, { $pull: { students: studentId } });

    await logActivity(
      req.user._id,
      'COURSE_UNENROLL',
      `Se retiró un estudiante del curso "${course.name}"`,
      req
    );

    res.status(200).json({
      success: true,
      message: 'El estudiante ha sido retirado del curso exitosamente.'
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCourses,
  getCourseById,
  createCourse,
  updateCourse,
  setCourseStatus,
  enrollStudents,
  removeStudent
};
