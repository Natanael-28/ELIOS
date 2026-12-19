const mongoose = require('mongoose');
const Survey = require('../models/Survey');
const Course = require('../models/Course');
const Response = require('../models/Response');
const User = require('../models/User');

/**
 * Controlador de reportes estadísticos de ELIOS.
 *
 * Los conteos globales se resuelven con agregaciones en MongoDB, mientras que
 * el desglose pregunta por pregunta se calcula en memoria: el cuestionario es
 * un arreglo embebido en la encuesta y recorrerlo resulta más claro que
 * construir una canalización distinta por cada tipo de pregunta.
 */

/**
 * Calcula el desglose estadístico de una pregunta a partir de los valores recibidos.
 * @param {object} question - Subdocumento de la pregunta
 * @param {Array} values - Valores respondidos para esa pregunta
 * @returns {object} Resumen acorde al tipo de pregunta
 */
const summarizeQuestion = (question, values) => {
  const summary = {
    questionId: question._id,
    text: question.text,
    type: question.type,
    totalAnswers: values.length
  };

  switch (question.type) {
    case 'opcion_unica':
    case 'opcion_multiple': {
      // Inicializar el conteo con todas las opciones para incluir las que nadie eligió
      const counts = {};
      question.options.forEach((option) => {
        counts[option] = 0;
      });

      values.forEach((value) => {
        const selected = Array.isArray(value) ? value : [value];
        selected.forEach((option) => {
          if (counts[option] !== undefined) {
            counts[option] += 1;
          }
        });
      });

      const totalSelections = Object.values(counts).reduce((sum, count) => sum + count, 0);

      summary.options = question.options.map((option) => ({
        option,
        count: counts[option],
        percentage: totalSelections > 0
          ? Number(((counts[option] / totalSelections) * 100).toFixed(2))
          : 0
      }));
      return summary;
    }

    case 'verdadero_falso': {
      const trueCount = values.filter((value) => value === true).length;
      const falseCount = values.filter((value) => value === false).length;

      summary.options = [
        {
          option: 'Verdadero',
          count: trueCount,
          percentage: values.length > 0 ? Number(((trueCount / values.length) * 100).toFixed(2)) : 0
        },
        {
          option: 'Falso',
          count: falseCount,
          percentage: values.length > 0 ? Number(((falseCount / values.length) * 100).toFixed(2)) : 0
        }
      ];
      return summary;
    }

    case 'escala_1_5': {
      const numericValues = values.map((value) => Number(value)).filter((value) => !Number.isNaN(value));

      // Distribución por cada punto de la escala, útil para graficar en el frontend
      const distribution = [1, 2, 3, 4, 5].map((point) => ({
        option: point,
        count: numericValues.filter((value) => value === point).length
      }));

      const sum = numericValues.reduce((total, value) => total + value, 0);

      summary.average = numericValues.length > 0
        ? Number((sum / numericValues.length).toFixed(2))
        : 0;
      summary.distribution = distribution;
      return summary;
    }

    case 'respuesta_abierta':
      // Las respuestas abiertas se entregan completas para su lectura cualitativa
      summary.answers = values.filter((value) => typeof value === 'string');
      return summary;

    default:
      return summary;
  }
};

/**
 * @desc    Obtener el reporte estadístico completo de una encuesta
 * @route   GET /api/v1/reports/surveys/:surveyId
 * @access  Privado (Administrador, Docente autor)
 */
const getSurveyReport = async (req, res, next) => {
  try {
    const survey = await Survey.findOne({ _id: req.params.surveyId, isDeleted: false })
      .populate('targetCourses', 'name jornada');

    if (!survey) {
      res.status(404);
      return next(new Error('La encuesta indicada no existe.'));
    }

    if (req.user.role !== 'Administrador' && survey.creator.toString() !== req.user._id.toString()) {
      res.status(403);
      return next(new Error('No tiene permisos para consultar el reporte de una encuesta de otro autor.'));
    }

    const targetCourseIds = survey.targetCourses.map((course) => course._id);

    // Contar los estudiantes únicos convocados: un estudiante puede estar
    // inscrito en más de un curso destino y no debe contarse dos veces
    const [targetedResult] = await Course.aggregate([
      { $match: { _id: { $in: targetCourseIds }, status: true } },
      { $unwind: '$students' },
      { $group: { _id: null, students: { $addToSet: '$students' } } },
      { $project: { _id: 0, total: { $size: '$students' } } }
    ]);

    const targetedStudents = targetedResult ? targetedResult.total : 0;

    const responses = await Response.find({ survey: survey._id }).select('answers');

    // Agrupar los valores respondidos por identificador de pregunta
    const valuesByQuestion = new Map();
    responses.forEach((response) => {
      response.answers.forEach((answer) => {
        const questionId = answer.questionId.toString();

        if (!valuesByQuestion.has(questionId)) {
          valuesByQuestion.set(questionId, []);
        }

        valuesByQuestion.get(questionId).push(answer.value);
      });
    });

    const questionReports = survey.questions.map((question) =>
      summarizeQuestion(question, valuesByQuestion.get(question._id.toString()) || [])
    );

    res.status(200).json({
      success: true,
      data: {
        survey: {
          id: survey._id,
          title: survey.title,
          category: survey.category,
          status: survey.status,
          deadline: survey.deadline,
          targetCourses: survey.targetCourses
        },
        participation: {
          targetedStudents,
          totalResponses: responses.length,
          participationRate: targetedStudents > 0
            ? Number(((responses.length / targetedStudents) * 100).toFixed(2))
            : 0
        },
        questions: questionReports
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Obtener los indicadores globales de la plataforma
 * @route   GET /api/v1/reports/overview
 * @access  Privado (Administrador)
 */
const getOverview = async (req, res, next) => {
  try {
    const [usersByRole, surveysByStatus, totalCourses, totalResponses] = await Promise.all([
      User.aggregate([
        { $group: { _id: '$role', total: { $sum: 1 }, active: { $sum: { $cond: ['$status', 1, 0] } } } },
        { $project: { _id: 0, role: '$_id', total: 1, active: 1 } }
      ]),
      Survey.aggregate([
        { $match: { isDeleted: false } },
        { $group: { _id: '$status', total: { $sum: 1 } } },
        { $project: { _id: 0, status: '$_id', total: 1 } }
      ]),
      Course.countDocuments({ status: true }),
      Response.countDocuments()
    ]);

    res.status(200).json({
      success: true,
      data: {
        usersByRole,
        surveysByStatus,
        activeCourses: totalCourses,
        totalResponses
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Obtener la relación de estudiantes que aún no responden una encuesta
 * @route   GET /api/v1/reports/surveys/:surveyId/pending
 * @access  Privado (Administrador, Docente autor)
 */
const getPendingStudents = async (req, res, next) => {
  try {
    const survey = await Survey.findOne({ _id: req.params.surveyId, isDeleted: false });

    if (!survey) {
      res.status(404);
      return next(new Error('La encuesta indicada no existe.'));
    }

    if (req.user.role !== 'Administrador' && survey.creator.toString() !== req.user._id.toString()) {
      res.status(403);
      return next(new Error('No tiene permisos para consultar el reporte de una encuesta de otro autor.'));
    }

    // Estudiantes convocados a través de los cursos destino de la encuesta
    const courses = await Course.find({
      _id: { $in: survey.targetCourses },
      status: true
    }).select('students');

    const targetedIds = [
      ...new Set(courses.flatMap((course) => course.students.map((student) => student.toString())))
    ];

    const answeredIds = await Response.find({ survey: survey._id }).distinct('student');
    const answeredSet = new Set(answeredIds.map((id) => id.toString()));

    const pendingIds = targetedIds
      .filter((id) => !answeredSet.has(id))
      .map((id) => new mongoose.Types.ObjectId(id));

    const pendingStudents = await User.find({ _id: { $in: pendingIds }, status: true })
      .select('name email')
      .sort('name');

    res.status(200).json({
      success: true,
      data: pendingStudents,
      meta: {
        targetedStudents: targetedIds.length,
        pendingStudents: pendingStudents.length
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSurveyReport,
  getOverview,
  getPendingStudents
};
