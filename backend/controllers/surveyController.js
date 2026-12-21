const Survey = require('../models/Survey');
const Course = require('../models/Course');
const Response = require('../models/Response');
const { logActivity } = require('../utils/activityLogger');

/**
 * Controlador de encuestas de ELIOS.
 *
 * El acceso a cada encuesta depende del rol: el administrador ve todo el
 * catálogo, el docente solo las encuestas que creó y el estudiante únicamente
 * las encuestas activas dirigidas a los cursos en los que está inscrito.
 */

// Tipos de pregunta que exigen un listado de opciones para poder responderse
const TYPES_REQUIRING_OPTIONS = ['opcion_unica', 'opcion_multiple'];

/**
 * Valida la estructura del arreglo de preguntas de una encuesta.
 *
 * El esquema de Mongoose ya cubre el enunciado y el tipo, pero no puede
 * expresar que las preguntas de selección necesiten al menos dos opciones.
 *
 * @param {Array} questions - Preguntas recibidas en la solicitud
 * @returns {object|null} Mapa de errores por índice de pregunta, o null si es válido
 */
const validateQuestions = (questions) => {
  const errors = {};

  if (!Array.isArray(questions) || questions.length === 0) {
    return { questions: 'La encuesta debe contener al menos una pregunta.' };
  }

  questions.forEach((question, index) => {
    if (TYPES_REQUIRING_OPTIONS.includes(question.type)) {
      const options = Array.isArray(question.options)
        ? question.options.filter((option) => option && option.trim() !== '')
        : [];

      if (options.length < 2) {
        errors[`questions[${index}].options`] =
          `Las preguntas de tipo "${question.type}" requieren al menos dos opciones.`;
      }
    }
  });

  return Object.keys(errors).length > 0 ? errors : null;
};

/**
 * Determina si el usuario autenticado puede administrar la encuesta indicada.
 * @param {object} user - Usuario autenticado
 * @param {object} survey - Documento de la encuesta
 * @returns {boolean} true si es administrador o autor de la encuesta
 */
const canManageSurvey = (user, survey) => {
  if (user.role === 'Administrador') {
    return true;
  }

  return survey.creator.toString() === user._id.toString();
};

/**
 * @desc    Obtener listado paginado de encuestas según el rol del solicitante
 * @route   GET /api/v1/surveys
 * @access  Privado
 */
const getSurveys = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, status, category } = req.query;

    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
    const skip = (currentPage - 1) * parsedLimit;

    const filter = { isDeleted: false };

    if (status) {
      filter.status = status;
    }

    if (category) {
      filter.category = category;
    }

    if (req.user.role === 'Docente') {
      // El docente administra únicamente las encuestas de su autoría
      filter.creator = req.user._id;
    } else if (req.user.role === 'Estudiante') {
      // El estudiante solo ve encuestas activas dirigidas a sus cursos
      const enrolledCourses = await Course.find({ students: req.user._id, status: true }).select('_id');

      filter.targetCourses = { $in: enrolledCourses.map((course) => course._id) };
      filter.status = 'Activa';
    }

    const [surveys, totalSurveys] = await Promise.all([
      Survey.find(filter)
        .populate('creator', 'name email')
        .populate('targetCourses', 'name jornada')
        .sort('-createdAt')
        .skip(skip)
        .limit(parsedLimit),
      Survey.countDocuments(filter)
    ]);

    res.status(200).json({
      success: true,
      data: surveys,
      pagination: {
        totalItems: totalSurveys,
        totalPages: Math.ceil(totalSurveys / parsedLimit),
        currentPage,
        limit: parsedLimit
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Obtener el detalle de una encuesta con sus preguntas
 * @route   GET /api/v1/surveys/:id
 * @access  Privado
 */
const getSurveyById = async (req, res, next) => {
  try {
    const survey = await Survey.findOne({ _id: req.params.id, isDeleted: false })
      .populate('creator', 'name email')
      .populate('targetCourses', 'name jornada');

    if (!survey) {
      res.status(404);
      return next(new Error('La encuesta solicitada no existe.'));
    }

    if (req.user.role === 'Estudiante') {
      // Verificar que la encuesta esté activa y dirigida a un curso del estudiante
      const targetIds = survey.targetCourses.map((course) => course._id);
      const isTargeted = await Course.exists({
        _id: { $in: targetIds },
        students: req.user._id,
        status: true
      });

      if (!isTargeted || survey.status !== 'Activa') {
        res.status(403);
        return next(new Error('No tiene acceso a esta encuesta.'));
      }
    } else if (!canManageSurvey(req.user, survey)) {
      res.status(403);
      return next(new Error('No tiene permisos para consultar una encuesta de otro autor.'));
    }

    res.status(200).json({
      success: true,
      data: survey
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Crear una nueva encuesta en estado borrador
 * @route   POST /api/v1/surveys
 * @access  Privado (Administrador, Docente)
 */
const createSurvey = async (req, res, next) => {
  try {
    const { title, description, category, questions, targetCourses, scheduledAt, deadline } = req.body;

    const questionErrors = validateQuestions(questions);
    if (questionErrors) {
      res.status(400);
      return next(new Error(JSON.stringify(questionErrors)));
    }

    // Comprobar que los cursos destino existan antes de crear la encuesta
    if (Array.isArray(targetCourses) && targetCourses.length > 0) {
      const foundCourses = await Course.countDocuments({ _id: { $in: targetCourses } });

      if (foundCourses !== targetCourses.length) {
        res.status(400);
        return next(new Error('Uno o más cursos destino indicados no existen.'));
      }
    }

    const survey = await Survey.create({
      title,
      description,
      category,
      questions,
      targetCourses,
      scheduledAt,
      deadline,
      creator: req.user._id
    });

    await logActivity(
      req.user._id,
      'SURVEY_CREATE',
      `Se creó la encuesta "${survey.title}" con ${survey.questions.length} pregunta(s)`,
      req
    );

    res.status(201).json({
      success: true,
      message: 'La encuesta ha sido creada exitosamente en estado borrador.',
      data: survey
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Actualizar una encuesta que aún no ha recibido respuestas
 * @route   PUT /api/v1/surveys/:id
 * @access  Privado (Administrador, Docente autor)
 */
const updateSurvey = async (req, res, next) => {
  try {
    const { title, description, category, questions, targetCourses, scheduledAt, deadline } = req.body;

    const survey = await Survey.findOne({ _id: req.params.id, isDeleted: false });

    if (!survey) {
      res.status(404);
      return next(new Error('La encuesta que intenta actualizar no existe.'));
    }

    if (!canManageSurvey(req.user, survey)) {
      res.status(403);
      return next(new Error('No tiene permisos para modificar una encuesta de otro autor.'));
    }

    // Bloquear cambios de cuestionario cuando ya existen respuestas registradas,
    // de lo contrario los reportes quedarían referenciando preguntas inexistentes
    if (questions !== undefined) {
      const hasResponses = await Response.exists({ survey: survey._id });

      if (hasResponses) {
        res.status(409);
        return next(new Error('No es posible modificar las preguntas de una encuesta que ya tiene respuestas registradas.'));
      }

      const questionErrors = validateQuestions(questions);
      if (questionErrors) {
        res.status(400);
        return next(new Error(JSON.stringify(questionErrors)));
      }

      survey.questions = questions;
    }

    if (targetCourses !== undefined) {
      const foundCourses = await Course.countDocuments({ _id: { $in: targetCourses } });

      if (foundCourses !== targetCourses.length) {
        res.status(400);
        return next(new Error('Uno o más cursos destino indicados no existen.'));
      }

      survey.targetCourses = targetCourses;
    }

    if (title !== undefined) survey.title = title;
    if (description !== undefined) survey.description = description;
    if (category !== undefined) survey.category = category;
    if (scheduledAt !== undefined) survey.scheduledAt = scheduledAt;
    if (deadline !== undefined) survey.deadline = deadline;

    await survey.save();

    await logActivity(
      req.user._id,
      'SURVEY_UPDATE',
      `Se actualizó la encuesta "${survey.title}"`,
      req
    );

    res.status(200).json({
      success: true,
      message: 'La encuesta ha sido actualizada exitosamente.',
      data: survey
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Cambiar el estado de publicación de una encuesta
 * @route   PATCH /api/v1/surveys/:id/status
 * @access  Privado (Administrador, Docente autor)
 */
const setSurveyStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const allowedStates = ['Borrador', 'Programada', 'Activa', 'Finalizada'];

    if (!allowedStates.includes(status)) {
      res.status(400);
      return next(new Error(`El estado "${status}" no es válido. Estados permitidos: ${allowedStates.join(', ')}.`));
    }

    const survey = await Survey.findOne({ _id: req.params.id, isDeleted: false });

    if (!survey) {
      res.status(404);
      return next(new Error('La encuesta que intenta modificar no existe.'));
    }

    if (!canManageSurvey(req.user, survey)) {
      res.status(403);
      return next(new Error('No tiene permisos para modificar una encuesta de otro autor.'));
    }

    // Una encuesta sin cursos destino no puede recibir respuestas de nadie
    if (status === 'Activa' && survey.targetCourses.length === 0) {
      res.status(400);
      return next(new Error('No puede activar una encuesta que no tiene cursos destino asignados.'));
    }

    survey.status = status;
    await survey.save();

    await logActivity(
      req.user._id,
      'SURVEY_STATUS_CHANGE',
      `La encuesta "${survey.title}" pasó al estado "${status}"`,
      req
    );

    res.status(200).json({
      success: true,
      message: `La encuesta ha pasado al estado "${status}" exitosamente.`,
      data: survey
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Eliminar lógicamente una encuesta
 * @route   DELETE /api/v1/surveys/:id
 * @access  Privado (Administrador, Docente autor)
 */
const deleteSurvey = async (req, res, next) => {
  try {
    const survey = await Survey.findOne({ _id: req.params.id, isDeleted: false });

    if (!survey) {
      res.status(404);
      return next(new Error('La encuesta que intenta eliminar no existe.'));
    }

    if (!canManageSurvey(req.user, survey)) {
      res.status(403);
      return next(new Error('No tiene permisos para eliminar una encuesta de otro autor.'));
    }

    survey.isDeleted = true;
    await survey.save();

    await logActivity(
      req.user._id,
      'SURVEY_DELETE',
      `Se eliminó la encuesta "${survey.title}"`,
      req
    );

    res.status(200).json({
      success: true,
      message: 'La encuesta ha sido eliminada exitosamente.'
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSurveys,
  getSurveyById,
  createSurvey,
  updateSurvey,
  setSurveyStatus,
  deleteSurvey
};
