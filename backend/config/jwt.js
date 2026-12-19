/**
 * Resolución centralizada de la configuración de JWT.
 *
 * La firma y la verificación del token deben usar exactamente el mismo
 * secreto. Mantener el valor en un solo módulo evita que una de las dos
 * operaciones recurra a un valor por defecto que la otra desconoce, lo que
 * produce sesiones que inician correctamente pero fallan en cada petición
 * posterior con un 401.
 */

// Secreto de respaldo exclusivo para desarrollo local sin archivo .env
const DEVELOPMENT_FALLBACK_SECRET = 'elios_desarrollo_local_no_usar_en_produccion';

const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && !process.env.JWT_SECRET) {
  // En producción nunca se admite un secreto embebido en el código fuente
  throw new Error(
    '[Configuración] La variable de entorno JWT_SECRET es obligatoria en producción. ' +
    'Defínala antes de iniciar el servidor de ELIOS.'
  );
}

if (!isProduction && !process.env.JWT_SECRET) {
  console.warn(
    '[Advertencia] No se encontró JWT_SECRET. Se usará un secreto de desarrollo. ' +
    'Copie el archivo .env.example a .env antes de desplegar la aplicación.'
  );
}

const jwtSecret = process.env.JWT_SECRET || DEVELOPMENT_FALLBACK_SECRET;
const jwtExpire = process.env.JWT_EXPIRE || '30d';

module.exports = {
  jwtSecret,
  jwtExpire
};
