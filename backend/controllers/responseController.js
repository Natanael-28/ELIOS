const Response = require('../models/Response');
const Survey = require('../models/Survey');
const Course = require('../models/Course');
const { logActivity } = require('../utils/activityLogger');

/**
 * Controlador de respuestas de encuestas de ELIOS.
 *
 * Antes de registrar un envío se comprueba que la encuesta esté abierta, que
 * el estudiante pertenezca a alguno de los cursos destino y que cada respuesta
 * sea coherente con el tipo de pregunta que contesta.
 */

/**
 * Valida que el valor enviado corresponda al tipo de la pregunta.
 * @param {object} question - Subdocumento de la pregunta
 * @param {*} value - Valor enviado por el estudiante
 * @returns {string|null} Mensaje de error, o null si el valor es válido
 */
const validateAnswerValue = (question, value) => {
  switch (question.type) {
    case 'opcion_unica':
      if (typeof value !== 'string' || !question.options.includes(value)) {
        return 'La respuesta debe corresponder a una de las opciones disponibles.';
      }
      return null;

    case 'opcion_multiple': {
      if (!Array.isArray(value) || value.length === 0) {
        return 'La respuesta debe ser un arreglo con al menos una de las opciones disponibles.';
      }

      const invalidOption = value.find((option) => !question.options.includes(option));
      if (invalidOption !== undefined) {
        return `La opción "${invalidOption}" no pertenece a las opciones disponibles.`;
      }
      return null;
    }

    case 'verdadero_falso':
      if (typeof value !== 'boolean') {
        return 'La respuesta debe ser verdadero o falso.';
      }
      return null;

    case 'escala_1_5': {
      const numericValue = Number(value);
      if (!Number.isInteger(numericValue) || numericValue < 1 || numericValue > 5) {
        return 'La respuesta debe ser un número entero entre 1 y 5.';
      }
      return null;
    }

    case 'respuesta_abierta':
      if (typeof value !== 'string' || value.trim() === '') {
        return 'La respuesta abierta no puede estar vacía.';
      }
      return null;

    default:
      return 'El tipo de pregunta no está soportado por la plataforma.';
  }
};

/**
 * Verifica que el conjunto de respuestas cubra el cuestionario completo y que
 * cada valor sea coherente con su pregunta.
 * @param {Array} questions - Preguntas de la encuesta
 * @param {Array} answers - Respuestas enviadas por el estudiante
 * @returns {object|null} Mapa de errores por pregunta, o null si es válido
 */
const validateAnswers = (questions, answers) => {
  const errors = {};

  if (!Array.isArray(answers) || answers.length === 0) {
    return { answers: 'Debe enviar al menos una respuesta.' };
  }

  // Indexar las respuestas recibidas por identificador de pregunta
  const answersByQuestion = new Map();
  answers.forEach((answer) => {
    if (answer && answer.questionId) {
      answersByQuestion.set(answer.questionId.toString(), answer.value);
    }
  });

  questions.forEach((question) => {
    const questionId = question._id.toString();

    if (!answersByQuestion.has(questionId)) {
      errors[questionId] = 'Esta pregunta es obligatoria y no fue respondida.';
      return;
    }

    const validationError = validateAnswerValue(question, answersByQuestion.get(questionId));
    if (validationError) {
      errors[questionId] = validationError;
    }
  });

  // Rechazar respuestas que no correspondan a ninguna pregunta del cuestionario
  const validQuestionIds = new Set(questions.map((question) => question._id.toString()));
  answersByQuestion.forEach((value, questionId) => {
    if (!validQuestionIds.has(questionId)) {
      errors[questionId] = 'La pregunta indicada no pertenece a esta encuesta.';
    }
  });

  return Object.keys(errors).length > 0 ? errors : null;
};

/**
 * @desc    Registrar las respuestas de un estudiante a una encuesta
 * @route   POST /api/v1/responses
 * @access  Privado (Estudiante)
 */
const submitResponse = async (req, res, next) => {
  try {
    const { survey: surveyId, answers } = req.body;

    if (!surveyId) {
      res.status(400);
      return next(new Error('El identificador de la encuesta es obligatorio.'));
    }

    const survey = await Survey.findOne({ _id: surveyId, isDeleted: false });

    if (!survey) {
      res.status(404);
      return next(new Error('La encuesta indicada no existe.'));
    }

    if (survey.status !== 'Activa') {
      res.status(409);
      return next(new Error('La encuesta no se encuentra activa en este momento.'));
    }

    // Respetar la fecha límite configurada por el autor de la encuesta
    if (survey.deadline && new Date() > new Date(survey.deadline)) {
      res.status(409);
      return next(new Error('El plazo para responder esta encuesta ya finalizó.'));
    }

    // Confirmar que el estudiante pertenece a alguno de los cursos destino
    const isTargeted = await Course.exists({
      _id: { $in: survey.targetCourses },
      students: req.user._id,
      status: true
    });

    if (!isTargeted) {
      res.status(403);
      return next(new Error('Esta encuesta no está dirigida a ninguno de sus cursos.'));
    }

    // Comprobar el envío previo para devolver un mensaje claro antes de que
    // el índice único de la colección rechace la escritura
    const alreadyAnswered = await Response.exists({ survey: survey._id, student: req.user._id });

    if (alreadyAnswered) {
      res.status(409);
      return next(new Error('Usted ya registró sus respuestas para esta encuesta.'));
    }

    const answerErrors = validateAnswers(survey.questions, answers);
    if (answerErrors) {
      res.status(400);
      return next(new Error(JSON.stringify(answerErrors)));
    }

    const response = await Response.create({
      survey: survey._id,
      student: req.user._id,
      answers
    });

    await logActivity(
      req.user._id,
      'RESPONSE_SUBMIT',
      `El estudiante "${req.user.name}" respondió la encuesta "${survey.title}"`,
      req
    );

    res.status(201).json({
      success: true,
      message: 'Sus respuestas han sido registradas exitosamente.',
      data: response
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Obtener las respuestas registradas de una encuesta
 * @route   GET /api/v1/responses/survey/:surveyId
 * @access  Privado (Administrador, Docente autor)
 */
const getResponsesBySurvey = async (req, res, next) => {
  try {
    const { page = 1, limit = 10 } = req.query;

    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
    const skip = (currentPage - 1) * parsedLimit;

    const survey = await Survey.findOne({ _id: req.params.surveyId, isDeleted: false });

    if (!survey) {
      res.status(404);
      return next(new Error('La encuesta indicada no existe.'));
    }

    if (req.user.role !== 'Administrador' && survey.creator.toString() !== req.user._id.toString()) {
      res.status(403);
      return next(new Error('No tiene permisos para consultar las respuestas de una encuesta de otro autor.'));
    }

    const [responses, totalResponses] = await Promise.all([
      Response.find({ survey: survey._id })
        .populate('student', 'name email')
        .sort('-createdAt')
        .skip(skip)
        .limit(parsedLimit),
      Response.countDocuments({ survey: survey._id })
    ]);

    res.status(200).json({
      success: true,
      data: responses,
      pagination: {
        totalItems: totalResponses,
        totalPages: Math.ceil(totalResponses / parsedLimit),
        currentPage,
        limit: parsedLimit
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Obtener el historial de encuestas respondidas por el estudiante autenticado
 * @route   GET /api/v1/responses/me
 * @access  Privado (Estudiante)
 */
const getMyResponses = async (req, res, next) => {
  try {
    const responses = await Response.find({ student: req.user._id })
      .populate('survey', 'title category status deadline')
      .sort('-createdAt');

    res.status(200).json({
      success: true,
      data: responses
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  submitResponse,
  getResponsesBySurvey,
  getMyResponses
};
