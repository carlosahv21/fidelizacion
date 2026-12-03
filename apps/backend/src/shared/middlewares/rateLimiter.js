import rateLimit from 'express-rate-limit';
import ApiResponse from '#shared/utils/apiResponse.js';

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
