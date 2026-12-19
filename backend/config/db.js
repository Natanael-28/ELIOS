const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/elios_db');
    console.log(`[Database] MongoDB Conectado: ${conn.connection.host}`);
  } catch (error) {
    console.warn(`[Advertencia] Conexión fallida a MongoDB normal: ${error.message}`);

    // En producción no se recurre a la base en memoria: serviría una base
    // efímera que se vacía en cada reinicio, perdiendo los datos sin avisar.
    // Es preferible no arrancar y que el fallo sea visible de inmediato.
    if (process.env.NODE_ENV === 'production') {
      console.error(
        '[Error] No se pudo conectar a MongoDB y el entorno es de producción. ' +
        'Verifique MONGO_URI. ELIOS no arrancará con una base de datos en memoria.'
      );
      process.exit(1);
    }

    console.log(`[Auto-Fix] Iniciando MongoDB en memoria para pruebas locales...`);
    
    try {
      const { MongoMemoryServer } = require('mongodb-memory-server');
      const mongoServer = await MongoMemoryServer.create();
      const mongoUri = mongoServer.getUri();
      const conn = await mongoose.connect(mongoUri);
      console.log(`[Database] MongoDB en Memoria Conectado: ${conn.connection.host}`);
      
      // Auto-Seed Admin User
      const User = require('../models/User');
      const adminExists = await User.findOne({ role: 'Administrador' });
      if (!adminExists) {
        await User.create({
          name: 'Administrador Elios',
          email: 'admin@elios.edu.co',
          password: 'eliosadmin123',
          role: 'Administrador',
          status: true
        });
        console.log('[Seeder] ¡Administrador inicial creado con éxito en DB en memoria!');
      }
    } catch (memError) {
      console.error(`[Error] Fallo al iniciar BD en memoria: ${memError.message}`);
      process.exit(1);
    }
  }
};

module.exports = connectDB;
