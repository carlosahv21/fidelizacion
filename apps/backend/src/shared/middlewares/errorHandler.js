import ApiResponse from '#shared/utils/apiResponse.js';

/**
 * Manejador global de errores. Los AppError llevan su statusCode; cualquier
 * otro error es 500 y, en producción, no expone detalles técnicos.
 */
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
    let status = err.statusCode || 500;
    let message = err.isOperational ? err.message : 'Error interno del servidor';

    // Violación de unicidad en PostgreSQL (p. ej. teléfono repetido en el comercio).
    if (err.code === '23505' && !err.isOperational) {
        status = 409;
        message = 'El registro ya existe';
    }

    if (status >= 500) {
        console.error(`[Error] ${err.message}`);
        if (err.stack) console.error(err.stack);
    }

    const error = process.env.NODE_ENV === 'production' || err.isOperational ? null : err.message;

    return ApiResponse.error(res, status, message, { code: err.errorCode, data: err.data, error });
};

export default errorHandler;
