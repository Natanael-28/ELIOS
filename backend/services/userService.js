const User = require('../models/User');
const { logActivity } = require('../utils/activityLogger');

/**
 * Capa de servicios de usuarios de ELIOS.
 *
 * Centraliza las operaciones sobre la colección de usuarios para que tanto el
 * módulo de autenticación (perfil propio) como el panel administrativo
 * compartan las mismas reglas de negocio y la misma auditoría.
 *
 * Los errores se lanzan con la propiedad `statusCode` para que los
 * controladores puedan propagar el código HTTP correcto al middleware central.
 */

/**
 * Construye un error de negocio con su código HTTP asociado.
 * @param {string} message - Mensaje legible para el cliente
 * @param {number} statusCode - Código de estado HTTP
 * @returns {Error} Error enriquecido
 */
const buildError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/**
 * Obtiene un listado paginado de usuarios con filtros opcionales.
 * @param {object} query - Parámetros de consulta (page, limit, role, status, search)
 * @returns {Promise<{users: Array, pagination: object}>} Usuarios y metadatos de paginación
 */
const getUsers = async (query = {}) => {
  const { page = 1, limit = 10, role, status, search } = query;

  const currentPage = Math.max(parseInt(page, 10) || 1, 1);
  const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
  const skip = (currentPage - 1) * parsedLimit;

  // Armar filtro dinámico según los parámetros recibidos
  const filter = {};

  if (role) {
    filter.role = role;
  }

  if (status !== undefined && status !== '') {
    filter.status = status === 'true' || status === true;
  }

  if (search && search.trim() !== '') {
    // Búsqueda parcial e insensible a mayúsculas sobre nombre y correo
    const term = search.trim();
    filter.$or = [
      { name: { $regex: term, $options: 'i' } },
      { email: { $regex: term, $options: 'i' } }
    ];
  }

  const [users, totalUsers] = await Promise.all([
    User.find(filter).sort('-createdAt').skip(skip).limit(parsedLimit),
    User.countDocuments(filter)
  ]);

  return {
    users,
    pagination: {
      totalItems: totalUsers,
      totalPages: Math.ceil(totalUsers / parsedLimit),
      currentPage,
      limit: parsedLimit
    }
  };
};

/**
 * Obtiene un usuario por su identificador.
 * @param {string} userId - ID del usuario buscado
 * @returns {Promise<object>} Documento del usuario
 */
const getUserById = async (userId) => {
  const user = await User.findById(userId);

  if (!user) {
    throw buildError('El usuario solicitado no existe.', 404);
  }

  return user;
};

/**
 * Registra un nuevo usuario en el sistema.
 * @param {object} data - Datos del usuario (name, email, password, role, avatar)
 * @param {string} actorId - ID del usuario que ejecuta la acción
 * @param {object} req - Objeto de solicitud de Express para la auditoría
 * @returns {Promise<object>} Usuario creado sin la contraseña
 */
const createUser = async (data, actorId, req = null) => {
  const { name, email, password, role, avatar } = data;

  // Verificar que el correo no esté tomado antes de intentar la escritura
  const emailTaken = await User.findOne({ email: email.toLowerCase().trim() });
  if (emailTaken) {
    throw buildError('El correo electrónico ya se encuentra registrado en ELIOS.', 400);
  }

  const user = await User.create({
    name,
    email,
    password,
    role,
    avatar: avatar || ''
  });

  await logActivity(
    actorId,
    'USER_CREATE',
    `Se registró el usuario "${user.name}" (${user.email}) con rol "${user.role}"`,
    req
  );

  // El hook pre-save deja la contraseña en el documento en memoria
  const createdUser = user.toObject();
  delete createdUser.password;

  return createdUser;
};

/**
 * Actualiza los datos de un usuario existente.
 *
 * Solo aplica los campos que llegan definidos, de modo que sirve tanto para el
 * panel administrativo como para la edición del perfil propio.
 *
 * @param {string} userId - ID del usuario a modificar
 * @param {object} data - Campos a actualizar (name, email, role, avatar)
 * @param {string} actorId - ID del usuario que ejecuta la acción
 * @param {object} req - Objeto de solicitud de Express para la auditoría
 * @returns {Promise<object>} Usuario actualizado
 */
const updateUser = async (userId, data, actorId, req = null) => {
  const { name, email, role, avatar } = data;

  const user = await User.findById(userId);
  if (!user) {
    throw buildError('El usuario que intenta actualizar no existe.', 404);
  }

  // Validar unicidad del correo únicamente si viene un valor distinto al actual
  if (email !== undefined && email.toLowerCase().trim() !== user.email) {
    const emailTaken = await User.findOne({ email: email.toLowerCase().trim() });
    if (emailTaken) {
      throw buildError('El correo electrónico ya pertenece a otro usuario.', 400);
    }
    user.email = email;
  }

  if (name !== undefined) {
    user.name = name;
  }

  if (role !== undefined) {
    user.role = role;
  }

  if (avatar !== undefined) {
    user.avatar = avatar;
  }

  await user.save();

  // Diferenciar en la bitácora la edición del perfil propio de la administrativa
  const isSelfUpdate = actorId && actorId.toString() === userId.toString();
  await logActivity(
    actorId,
    isSelfUpdate ? 'PROFILE_UPDATE' : 'USER_UPDATE',
    isSelfUpdate
      ? `El usuario "${user.name}" actualizó los datos de su perfil`
      : `Se actualizaron los datos del usuario "${user.name}" (${user.email})`,
    req
  );

  return user;
};

/**
 * Asigna una nueva contraseña a un usuario.
 * @param {string} userId - ID del usuario objetivo
 * @param {string} newPassword - Contraseña en texto plano (se encripta en el modelo)
 * @param {string} actorId - ID del usuario que ejecuta la acción
 * @param {object} req - Objeto de solicitud de Express para la auditoría
 * @returns {Promise<void>}
 */
const changePassword = async (userId, newPassword, actorId, req = null) => {
  const user = await User.findById(userId).select('+password');

  if (!user) {
    throw buildError('El usuario que intenta actualizar no existe.', 404);
  }

  user.password = newPassword;
  await user.save();

  const isSelfUpdate = actorId && actorId.toString() === userId.toString();
  await logActivity(
    actorId,
    'PASSWORD_CHANGE',
    isSelfUpdate
      ? `El usuario "${user.name}" cambió su propia contraseña`
      : `Se restableció la contraseña del usuario "${user.name}" (${user.email})`,
    req
  );
};

/**
 * Cambia el estado de un usuario (eliminación lógica).
 *
 * ELIOS no borra usuarios de forma física para no perder la trazabilidad de las
 * respuestas y de la bitácora asociadas a la cuenta.
 *
 * @param {string} userId - ID del usuario objetivo
 * @param {boolean} status - Nuevo estado (true = activo, false = inactivo)
 * @param {string} actorId - ID del usuario que ejecuta la acción
 * @param {object} req - Objeto de solicitud de Express para la auditoría
 * @returns {Promise<object>} Usuario con el estado actualizado
 */
const setUserStatus = async (userId, status, actorId, req = null) => {
  const user = await User.findById(userId);

  if (!user) {
    throw buildError('El usuario que intenta modificar no existe.', 404);
  }

  // Impedir que un administrador se desactive a sí mismo y pierda el acceso
  if (actorId && actorId.toString() === userId.toString() && status === false) {
    throw buildError('No puede desactivar su propia cuenta de administrador.', 400);
  }

  user.status = status;
  await user.save();

  await logActivity(
    actorId,
    status ? 'USER_ACTIVATE' : 'USER_DEACTIVATE',
    `Se ${status ? 'activó' : 'desactivó'} la cuenta del usuario "${user.name}" (${user.email})`,
    req
  );

  return user;
};

module.exports = {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  changePassword,
  setUserStatus
};
