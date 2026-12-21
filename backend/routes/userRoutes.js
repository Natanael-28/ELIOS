const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { protect } = require('../middlewares/authMiddleware');
const { restrictTo } = require('../middlewares/roleMiddleware');
const {
  validateCreateUser,
  validateUpdateUser,
  validateChangePassword
} = require('../utils/validators');

// La gestión de usuarios es exclusiva del rol Administrador
router.use(protect);
router.use(restrictTo('Administrador'));

/**
 * @route   GET /api/v1/users
 * @desc    Listar usuarios con paginación y filtros por rol, estado o búsqueda
 */
router.get('/', userController.getUsers);

/**
 * @route   POST /api/v1/users
 * @desc    Registrar un nuevo usuario en la plataforma
 */
router.post('/', validateCreateUser, userController.createUser);

/**
 * @route   GET /api/v1/users/:id
 * @desc    Obtener el detalle de un usuario puntual
 */
router.get('/:id', userController.getUserById);

/**
 * @route   PUT /api/v1/users/:id
 * @desc    Actualizar nombre, correo, rol o avatar de un usuario
 */
router.put('/:id', validateUpdateUser, userController.updateUser);

/**
 * @route   PATCH /api/v1/users/:id/password
 * @desc    Restablecer la contraseña de un usuario
 */
router.patch('/:id/password', validateChangePassword, userController.resetPassword);

/**
 * @route   PATCH /api/v1/users/:id/status
 * @desc    Activar o desactivar la cuenta de un usuario (eliminación lógica)
 */
router.patch('/:id/status', userController.setUserStatus);

module.exports = router;
