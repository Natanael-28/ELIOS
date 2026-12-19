// Las variables de entorno deben cargarse antes que cualquier otro módulo,
// porque la configuración de JWT y de base de datos se resuelve al importarse
require('dotenv').config();

const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const { errorHandler } = require('./middlewares/errorMiddleware');

// Importar rutas modulares
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const courseRoutes = require('./routes/courseRoutes');
const surveyRoutes = require('./routes/surveyRoutes');
const configRoutes = require('./routes/configRoutes');
const logRoutes = require('./routes/logRoutes');
const reportRoutes = require('./routes/reportRoutes');
const responseRoutes = require('./routes/responseRoutes');

const app = express();

// 1. Seguridad con Helmet
app.use(helmet());

// 2. Compresión HTTP
app.use(compression());

// 3. Logger de Desarrollo (Morgan)
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// 4. Configuración dinámica de CORS para producción y desarrollo (Vercel)
const allowedOrigin = process.env.FRONTEND_URL || '*';
const corsOptions = {
  origin: allowedOrigin === '*' ? true : (origin, callback) => {
    // Permitir solicitudes sin origen (como Postman o llamadas locales sin encabezado origin) o que coincidan con la URL configurada
    if (!origin || origin === allowedOrigin) {
      callback(null, true);
    } else {
      callback(new Error('Acceso denegado por políticas de CORS de ELIOS.'));
    }
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true
};
app.use(cors(corsOptions));

// Parsers para el procesamiento de cuerpos HTTP
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Ruta de salud de la API (Health check)
app.get('/api/v1/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'ELIOS API está en funcionamiento y respondiendo correctamente.',
    timestamp: new Date()
  });
});

// Registrar rutas modulares del backend
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/courses', courseRoutes);
app.use('/api/v1/surveys', surveyRoutes);
app.use('/api/v1/config', configRoutes);
app.use('/api/v1/logs', logRoutes);
app.use('/api/v1/reports', reportRoutes);
app.use('/api/v1/responses', responseRoutes);

// Servir archivos estáticos del frontend (HTML, CSS, JS)
// Esto permite acceder al frontend desde http://localhost:PORT/login.html, etc.
app.use(express.static(path.join(__dirname, '../frontend')));

// Middleware para rutas inexistentes (404)
app.use('*', (req, res, next) => {
  res.status(404);
  const error = new Error(`Ruta no encontrada - ${req.originalUrl}`);
  next(error);
});

// Middleware centralizado de errores
app.use(errorHandler);

module.exports = app;
