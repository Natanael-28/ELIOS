const mongoose = require('mongoose');
const User = require('../models/User');
require('dotenv').config();

const seedAdmin = async () => {
  try {
    // Conectar a la base de datos
    console.log('[Seeder] Conectando a la base de datos...');
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/elios_db');
    console.log('[Seeder] Conexión establecida.');

    // Verificar si ya existe algún administrador
    const adminExists = await User.findOne({ role: 'Administrador' });

    if (adminExists) {
      console.log(`[Seeder] Ya existe un Administrador registrado: ${adminExists.email}`);
      console.log('[Seeder] No se realizaron cambios.');
      process.exit(0);
    }

    // Crear administrador por defecto
    const defaultAdmin = {
      name: 'Administrador Elios',
      email: 'admin@elios.edu.co',
      password: 'eliosadmin123', // Mínimo 8 caracteres, se encriptará en pre-save hook
      role: 'Administrador',
      status: true
    };

    await User.create(defaultAdmin);
    console.log('[Seeder] ¡Administrador inicial creado con éxito!');
    console.log('----------------------------------------------------');
    console.log(`Correo: ${defaultAdmin.email}`);
    console.log(`Contraseña: ${defaultAdmin.password}`);
    console.log('----------------------------------------------------');
    console.log('[Importante] Cambie la contraseña por defecto en el panel tras el primer acceso.');
    
    process.exit(0);
  } catch (error) {
    console.error(`[Seeder Error] Fallo al sembrar el usuario administrador: ${error.message}`);
    process.exit(1);
  }
};

seedAdmin();
