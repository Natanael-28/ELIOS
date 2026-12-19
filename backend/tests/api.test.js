const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

// El secreto debe quedar definido antes de importar la aplicación, porque la
// configuración de JWT se resuelve en el momento de la importación
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'secreto_exclusivo_de_pruebas_de_elios';

const app = require('../app');
const User = require('../models/User');

let mongoServer;
let server;
let baseUrl;

// Credenciales creadas durante la preparación del entorno de pruebas
const ADMIN = { email: 'admin.pruebas@elios.edu.co', password: 'adminpruebas123' };
const TEACHER = { email: 'docente.pruebas@elios.edu.co', password: 'docentepruebas123' };
const STUDENT = { email: 'alumno.pruebas@elios.edu.co', password: 'alumnopruebas123' };

// Identificadores compartidos entre pruebas del mismo flujo
const context = {};

/**
 * Ejecuta una petición contra la instancia de pruebas.
 * @param {string} method - Verbo HTTP
 * @param {string} path - Ruta relativa a /api/v1
 * @param {object} [options] - Cuerpo y token de la petición
 * @returns {Promise<{status: number, body: object}>} Respuesta normalizada
 */
const request = async (method, path, { body, token } = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  return {
    status: response.status,
    body: await response.json().catch(() => ({}))
  };
};

/**
 * Obtiene un token de acceso para las credenciales indicadas.
 * @param {object} credentials - Correo y contraseña
 * @returns {Promise<string>} Token JWT
 */
const loginAs = async (credentials) => {
  const { body } = await request('POST', '/api/v1/auth/login', { body: credentials });
  return body.token;
};

test.before(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  // Sembrar el administrador que ejecutará las operaciones privilegiadas
  await User.create({
    name: 'Administrador de Pruebas',
    email: ADMIN.email,
    password: ADMIN.password,
    role: 'Administrador',
    status: true
  });

  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  context.adminToken = await loginAs(ADMIN);
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

test('la API responde el chequeo de salud sin autenticación', async () => {
  const { status, body } = await request('GET', '/api/v1/health');

  assert.equal(status, 200);
  assert.equal(body.success, true);
});

test('el inicio de sesión entrega un token utilizable en rutas protegidas', async () => {
  const { status, body } = await request('GET', '/api/v1/auth/me', { token: context.adminToken });

  assert.equal(status, 200);
  assert.equal(body.data.role, 'Administrador');
});

test('las rutas protegidas rechazan peticiones sin token', async () => {
  const { status } = await request('GET', '/api/v1/users');

  assert.equal(status, 401);
});

test('el administrador registra usuarios de cada rol', async () => {
  const teacher = await request('POST', '/api/v1/users', {
    token: context.adminToken,
    body: { name: 'Docente de Pruebas', email: TEACHER.email, password: TEACHER.password, role: 'Docente' }
  });

  const student = await request('POST', '/api/v1/users', {
    token: context.adminToken,
    body: { name: 'Alumno de Pruebas', email: STUDENT.email, password: STUDENT.password, role: 'Estudiante' }
  });

  assert.equal(teacher.status, 201);
  assert.equal(student.status, 201);
  assert.equal(teacher.body.data.password, undefined, 'la contraseña no debe viajar en la respuesta');

  context.teacherId = teacher.body.data._id;
  context.studentId = student.body.data._id;
});

test('el registro rechaza correos duplicados y roles inexistentes', async () => {
  const duplicated = await request('POST', '/api/v1/users', {
    token: context.adminToken,
    body: { name: 'Duplicado', email: TEACHER.email, password: 'otraclave123', role: 'Docente' }
  });

  const invalidRole = await request('POST', '/api/v1/users', {
    token: context.adminToken,
    body: { name: 'Rol Inexistente', email: 'rector@elios.edu.co', password: 'otraclave123', role: 'Rector' }
  });

  assert.equal(duplicated.status, 400);
  assert.equal(invalidRole.status, 400);
});

test('un curso solo acepta usuarios con rol de docente', async () => {
  const valid = await request('POST', '/api/v1/courses', {
    token: context.adminToken,
    body: { name: '11-01', grado: '11', jornada: 'Mañana', teacher: context.teacherId }
  });

  const invalid = await request('POST', '/api/v1/courses', {
    token: context.adminToken,
    body: { name: '11-02', grado: '11', jornada: 'Mañana', teacher: context.studentId }
  });

  assert.equal(valid.status, 201);
  assert.equal(invalid.status, 400);

  context.courseId = valid.body.data._id;
});

test('la inscripción de estudiantes no genera duplicados', async () => {
  const first = await request('POST', `/api/v1/courses/${context.courseId}/students`, {
    token: context.adminToken,
    body: { students: [context.studentId] }
  });

  const repeated = await request('POST', `/api/v1/courses/${context.courseId}/students`, {
    token: context.adminToken,
    body: { students: [context.studentId] }
  });

  assert.equal(first.status, 200);
  assert.equal(repeated.status, 200);
  assert.equal(repeated.body.data.students.length, 1);
});

test('las preguntas de selección exigen al menos dos opciones', async () => {
  const { status } = await request('POST', '/api/v1/surveys', {
    token: context.adminToken,
    body: {
      title: 'Encuesta inválida',
      category: 'Liderazgo',
      targetCourses: [context.courseId],
      questions: [{ text: 'Elija una opción', type: 'opcion_unica', options: ['Única'] }]
    }
  });

  assert.equal(status, 400);
});

test('una encuesta se crea en borrador y se publica como activa', async () => {
  const created = await request('POST', '/api/v1/surveys', {
    token: context.adminToken,
    body: {
      title: 'Diagnóstico de liderazgo',
      category: 'Liderazgo',
      targetCourses: [context.courseId],
      questions: [
        { text: '¿Cómo califica su liderazgo?', type: 'escala_1_5' },
        { text: '¿Participa en actividades grupales?', type: 'verdadero_falso' },
        { text: '¿Qué rol asume en equipo?', type: 'opcion_unica', options: ['Líder', 'Apoyo', 'Observador'] },
        { text: 'Comentario libre', type: 'respuesta_abierta' }
      ]
    }
  });

  assert.equal(created.status, 201);
  assert.equal(created.body.data.status, 'Borrador');

  context.surveyId = created.body.data._id;
  context.questions = created.body.data.questions;

  const published = await request('PATCH', `/api/v1/surveys/${context.surveyId}/status`, {
    token: context.adminToken,
    body: { status: 'Activa' }
  });

  assert.equal(published.status, 200);
  assert.equal(published.body.data.status, 'Activa');
});

test('el estudiante solo ve las encuestas activas dirigidas a sus cursos', async () => {
  context.studentToken = await loginAs(STUDENT);

  const { status, body } = await request('GET', '/api/v1/surveys', { token: context.studentToken });

  assert.equal(status, 200);
  assert.equal(body.data.length, 1);
  assert.equal(body.data[0]._id, context.surveyId);
});

test('cada respuesta se valida contra el tipo de su pregunta', async () => {
  const [scale, booleanQuestion, choice, open] = context.questions;

  const invalidCases = [
    { description: 'escala fuera de rango', value: 9, questionId: scale._id },
    { description: 'booleano recibe texto', value: 'sí', questionId: booleanQuestion._id },
    { description: 'opción inexistente', value: 'Rector', questionId: choice._id },
    { description: 'respuesta abierta vacía', value: '   ', questionId: open._id }
  ];

  for (const invalidCase of invalidCases) {
    const answers = [
      { questionId: scale._id, value: 3 },
      { questionId: booleanQuestion._id, value: true },
      { questionId: choice._id, value: 'Líder' },
      { questionId: open._id, value: 'Comentario válido' }
    ].map((answer) =>
      answer.questionId === invalidCase.questionId
        ? { questionId: invalidCase.questionId, value: invalidCase.value }
        : answer
    );

    const { status } = await request('POST', '/api/v1/responses', {
      token: context.studentToken,
      body: { survey: context.surveyId, answers }
    });

    assert.equal(status, 400, `debía rechazar: ${invalidCase.description}`);
  }
});

test('las preguntas sin responder se reportan como obligatorias', async () => {
  const [scale] = context.questions;

  const { status, body } = await request('POST', '/api/v1/responses', {
    token: context.studentToken,
    body: { survey: context.surveyId, answers: [{ questionId: scale._id, value: 3 }] }
  });

  assert.equal(status, 400);
  assert.ok(Object.keys(body.errors).length >= 3);
});

test('un envío válido se registra y el segundo intento se rechaza', async () => {
  const [scale, booleanQuestion, choice, open] = context.questions;

  const answers = [
    { questionId: scale._id, value: 4 },
    { questionId: booleanQuestion._id, value: true },
    { questionId: choice._id, value: 'Líder' },
    { questionId: open._id, value: 'Me gusta coordinar al grupo.' }
  ];

  const first = await request('POST', '/api/v1/responses', {
    token: context.studentToken,
    body: { survey: context.surveyId, answers }
  });

  const second = await request('POST', '/api/v1/responses', {
    token: context.studentToken,
    body: { survey: context.surveyId, answers }
  });

  assert.equal(first.status, 201);
  assert.equal(second.status, 409);
});

test('el cuestionario queda bloqueado cuando la encuesta ya tiene respuestas', async () => {
  const { status } = await request('PUT', `/api/v1/surveys/${context.surveyId}`, {
    token: context.adminToken,
    body: { questions: [{ text: 'Pregunta nueva', type: 'respuesta_abierta' }] }
  });

  assert.equal(status, 409);
});

test('el reporte calcula participación y desglose por tipo de pregunta', async () => {
  const { status, body } = await request('GET', `/api/v1/reports/surveys/${context.surveyId}`, {
    token: context.adminToken
  });

  assert.equal(status, 200);
  assert.equal(body.data.participation.targetedStudents, 1);
  assert.equal(body.data.participation.totalResponses, 1);
  assert.equal(body.data.participation.participationRate, 100);

  const scaleReport = body.data.questions.find((question) => question.type === 'escala_1_5');
  assert.equal(scaleReport.average, 4);

  const choiceReport = body.data.questions.find((question) => question.type === 'opcion_unica');
  const leaderOption = choiceReport.options.find((option) => option.option === 'Líder');
  assert.equal(leaderOption.count, 1);
  assert.equal(leaderOption.percentage, 100);

  // Las opciones sin selecciones deben aparecer en cero, no omitirse
  const observerOption = choiceReport.options.find((option) => option.option === 'Observador');
  assert.equal(observerOption.count, 0);
});

test('el estudiante no accede a los módulos administrativos', async () => {
  const users = await request('GET', '/api/v1/users', { token: context.studentToken });
  const overview = await request('GET', '/api/v1/reports/overview', { token: context.studentToken });

  assert.equal(users.status, 403);
  assert.equal(overview.status, 403);
});

test('la bitácora registra las acciones ejecutadas durante el flujo', async () => {
  const { status, body } = await request('GET', '/api/v1/logs?limit=50', { token: context.adminToken });

  assert.equal(status, 200);
  assert.ok(body.pagination.totalItems > 0);

  const actions = body.data.map((entry) => entry.action);
  assert.ok(actions.includes('USER_CREATE'));
  assert.ok(actions.includes('RESPONSE_SUBMIT'));
});
