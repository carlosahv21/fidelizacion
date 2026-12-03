// merchants es la raíz del multi-tenant: no se filtra por merchant_id.
import knex from '#config/knex.js';
import { MERCHANT_STATUS } from '@fidelizacion/shared';

export function findActiveMerchantById(id) {
    return knex('merchants')
        .where({ id, status: MERCHANT_STATUS.ACTIVE })
        .first('id', 'name', 'slug', 'status');
}
