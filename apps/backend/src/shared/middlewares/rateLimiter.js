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
