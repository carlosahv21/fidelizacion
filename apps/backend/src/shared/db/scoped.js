// Acceso a datos con aislamiento por comercio.
//
// Regla del proyecto: toda consulta a una tabla del comercio (users, customers,
// loyalty_programs, cards, card_transactions) pasa por scoped(). Las rutas
// nunca consultan la base directamente; llaman a funciones de un repository
// que reciben merchantId como primer parámetro.
//
// El acceso del superadmin a datos de cualquier comercio será explícito
// (funciones propias con nombre que lo diga), nunca un scoped() sin merchantId.
import knex from '#config/knex.js';
import AppError from '#shared/utils/AppError.js';
import { isUuid } from '@fidelizacion/shared';

/** Falla si se intenta consultar datos del comercio sin un merchantId válido. */
export function requireMerchantId(merchantId) {
    if (!isUuid(merchantId)) {
        // Es un error de programación, no del usuario: 500 y log.
        throw new AppError('Consulta de datos del comercio sin merchantId', 500);
    }
    return merchantId;
}

/**
 * Query builder de `table` ya filtrado por el comercio.
 * Acepta alias: scoped('cards as c', id) filtra por c.merchant_id.
 */
export function scoped(table, merchantId, trx = knex) {
    requireMerchantId(merchantId);
    const alias = table.split(/\s+as\s+/i)[1]?.trim() || table;
    return trx(table).where(`${alias}.merchant_id`, merchantId);
}
