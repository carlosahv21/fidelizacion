/**
 * Error operacional con código HTTP. errorHandler lo convierte en respuesta.
 * @param {string} message - Mensaje para el cliente del API.
 * @param {number} statusCode - Código HTTP.
 * @param {string} [code] - Código estable para que el frontend reaccione.
 */
class AppError extends Error {
    constructor(message, statusCode = 500, code = null) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = true;
        // errorCode (no `code`): err.code ya lo usan los errores de PostgreSQL.
        this.errorCode = code;
        Error.captureStackTrace(this, this.constructor);
    }
}

export default AppError;
