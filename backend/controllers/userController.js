const userService = require('../services/userService');

/**
 * @desc    Obtener listado paginado de usuarios del sistema
 * @route   GET /api/v1/users
 * @access  Privado (Administrador)
 */
const getUsers = async (req, res, next) => {
  try {
    const { users, pagination } = await userService.getUsers(req.query);

    res.status(200).json({
      success: true,
      data: users,
      pagination
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    next(error);
  }
};

/**
 * @desc    Obtener el detalle de un usuario puntual
 * @route   GET /api/v1/users/:id
 * @access  Privado (Administrador)
 */
const getUserById = async (req, res, next) => {
  try {
    const user = await userService.getUserById(req.params.id);

    res.status(200).json({
      success: true,
      data: user
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    next(error);
  }
};

/**
 * @desc    Registrar un nuevo usuario en la plataforma
 * @route   POST /api/v1/users
 * @access  Privado (Administrador)
 */
const createUser = async (req, res, next) => {
  try {
    const user = await userService.createUser(req.body, req.user._id, req);

    res.status(201).json({
      success: true,
      message: 'El usuario ha sido registrado exitosamente.',
      data: user
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    next(error);
  }
};

/**
 * @desc    Actualizar los datos de un usuario existente
 * @route   PUT /api/v1/users/:id
 * @access  Privado (Administrador)
 */
const updateUser = async (req, res, next) => {
  try {
    const { name, email, role, avatar } = req.body;

    const user = await userService.updateUser(
      req.params.id,
      { name, email, role, avatar },
      req.user._id,
      req
    );

    res.status(200).json({
      success: true,
      message: 'Los datos del usuario han sido actualizados exitosamente.',
      data: user
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    next(error);
  }
};

/**
 * @desc    Restablecer la contraseña de un usuario
 * @route   PATCH /api/v1/users/:id/password
 * @access  Privado (Administrador)
 */
const resetPassword = async (req, res, next) => {
  try {
    await userService.changePassword(req.params.id, req.body.password, req.user._id, req);

    res.status(200).json({
      success: true,
      message: 'La contraseña del usuario ha sido restablecida exitosamente.'
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    next(error);
  }
};

/**
 * @desc    Activar o desactivar la cuenta de un usuario (eliminación lógica)
 * @route   PATCH /api/v1/users/:id/status
 * @access  Privado (Administrador)
 */
const setUserStatus = async (req, res, next) => {
  try {
    const { status } = req.body;

    if (typeof status !== 'boolean') {
      res.status(400);
      return next(new Error('El campo "status" es obligatorio y debe ser un valor booleano.'));
    }

    const user = await userService.setUserStatus(req.params.id, status, req.user._id, req);

    res.status(200).json({
      success: true,
      message: `La cuenta del usuario ha sido ${status ? 'activada' : 'desactivada'} exitosamente.`,
      data: user
    });
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    next(error);
  }
};

module.exports = {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  resetPassword,
  setUserStatus
};
