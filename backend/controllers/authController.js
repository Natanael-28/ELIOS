const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const { logActivity } = require('../utils/activityLogger');
const userService = require('../services/userService');


/**
 * @desc    Iniciar sesión y obtener JWT
 * @route   POST /api/v1/auth/login
 * @access  Público
 */
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // 1. Validar presencia de campos
    if (!email || !password) {
      res.status(400);
      return next(new Error('Por favor ingrese correo electrónico y contraseña.'));
    }

    // 2. Buscar usuario e incluir explícitamente la contraseña
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      // Registrar intento de inicio de sesión fallido (sin ID de usuario)
      await logActivity(null, 'LOGIN_FAILED', `Intento de acceso fallido para el correo: "${email}" (Usuario no encontrado)`, req);
      res.status(401);
      return next(new Error('Credenciales inválidas.'));
    }

    // 3. Verificar si el usuario está inactivo
    if (!user.status) {
      await logActivity(user._id, 'LOGIN_FAILED', `Intento de acceso fallido para el usuario "${user.name}": Cuenta desactivada`, req);
      res.status(401);
      return next(new Error('Su cuenta ha sido desactivada. Comuníquese con el administrador.'));
    }

    // 4. Comparar contraseñas
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      await logActivity(user._id, 'LOGIN_FAILED', `Intento de acceso fallido para el usuario "${user.name}": Contraseña incorrecta`, req);
      res.status(401);
      return next(new Error('Credenciales inválidas.'));
    }

    // 5. Iniciar sesión exitosa: Generar Token
    const token = generateToken(user._id);

    // Registrar log de éxito
    await logActivity(user._id, 'LOGIN_SUCCESS', `Inicio de sesión exitoso para el usuario: "${user.name}" con rol: "${user.role}"`, req);

    // Omitir contraseña de la respuesta
    const userResponse = user.toObject();
    delete userResponse.password;

    res.status(200).json({
      success: true,
      message: 'Inicio de sesión exitoso.',
      token,
      user: userResponse
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    next(error);
  }
};

/**
 * @desc    Obtener información del usuario autenticado actual
 * @route   GET /api/v1/auth/me
 * @access  Privado
 */
const getMe = async (req, res, next) => {
  try {
    // req.user ya está poblado por el protect middleware
    res.status(200).json({
      success: true,
      data: req.user
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Actualizar perfil del propio usuario autenticado
 * @route   PUT /api/v1/auth/profile
 * @access  Privado
 */
const updateProfile = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { name, email, avatar } = req.body;

    // Ejecutar lógica de modificación reutilizando el servicio de usuarios
    const updatedUser = await userService.updateUser(userId, { name, email, avatar }, userId, req);

    res.status(200).json({
      success: true,
      message: 'Su perfil ha sido actualizado exitosamente.',
      data: updatedUser
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    next(error);
  }
};

module.exports = {
  login,
  getMe,
  updateProfile
};

