import AppError from './AppError.js';
import { isUuid } from '@fidelizacion/shared';

/**
 * Valida un id de la URL. Un id inválido responde 404 (no 400) para no revelar
 * nada sobre el formato ni la existencia de registros de otros comercios.
 */
export function requireUuidParam(value, notFoundMessage = 'Recurso no encontrado') {
    if (!isUuid(value)) throw new AppError(notFoundMessage, 404, 'NOT_FOUND');
    return value;
}
