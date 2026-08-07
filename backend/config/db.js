const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/elios_db');
    console.log(`[Database] MongoDB Conectado: ${conn.connection.host}`);
  } catch (error) {
    console.warn(`[Advertencia] Conexión fallida a MongoDB normal: ${error.message}`);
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
