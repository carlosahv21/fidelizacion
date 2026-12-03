import AppError from '#shared/utils/AppError.js';

/**
 * Valida req.body con un esquema zod y lo reemplaza por los datos limpios.
 * Error → 400 con { fields: { campo: mensaje } } para mostrar junto a cada campo.
 */
export const validateBody = (schema) => (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (result.success) {
        req.body = result.data;
        return next();
    }

    const fields = {};
    for (const issue of result.error.issues) {
        const key = issue.path[0] ?? '_';
        if (!fields[key]) fields[key] = issue.message;
    }

    const err = new AppError('Revisa los datos del formulario', 400, 'VALIDATION_ERROR');
    err.data = { fields };
    return next(err);
};
