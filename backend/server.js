// Cargar variables de entorno antes de importar los módulos que las consumen
require('dotenv').config();

const app = require('./app');
const connectDB = require('./config/db');

const PORT = process.env.PORT || 5000;

// Conectar a la base de datos y LUEGO iniciar el servidor
// Esto evita aceptar peticiones antes de que MongoDB esté listo
const startServer = async () => {
  await connectDB();

  const server = app.listen(PORT, () => {
    console.log(`[ELIOS Server] Servidor corriendo en modo [${process.env.NODE_ENV || 'development'}] en el puerto ${PORT}`);
  });

  // Manejo de rechazos de promesas no controlados (Unhandled Promise Rejections)
  process.on('unhandledRejection', (err, promise) => {
    console.error(`[Fatal Error] Error no controlado: ${err.message}`);
    // Cerrar el servidor y salir del proceso
    server.close(() => process.exit(1));
  });
};

startServer();
