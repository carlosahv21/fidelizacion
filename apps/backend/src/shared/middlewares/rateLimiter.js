import rateLimit from 'express-rate-limit';
import ApiResponse from '#shared/utils/apiResponse.js';

/** Páginas públicas (FID-17): 60 consultas por minuto por IP. */
export const publicLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) =>
        ApiResponse.error(res, 429, 'Demasiadas solicitudes. Espera un momento y vuelve a intentarlo.', {
            code: 'TOO_MANY_REQUESTS',
        }),
});

/**
 * Registro de clientes por QR (FID-18): 30 intentos por hora por IP. Cuenta
 * también los rechazados (así nadie prueba celulares en masa); no es más bajo
 * porque los clientes de un local suelen compartir el wifi (la misma IP).
 */
export const signupLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) =>
        ApiResponse.error(res, 429, 'Se hicieron muchos registros desde esta conexión. Intenta de nuevo en un rato.', {
            code: 'TOO_MANY_SIGNUPS',
        }),
});

/** Login y registro: 10 intentos cada 15 minutos por IP. */
export const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) =>
        ApiResponse.error(res, 429, 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.', {
            code: 'TOO_MANY_ATTEMPTS',
        }),
});
