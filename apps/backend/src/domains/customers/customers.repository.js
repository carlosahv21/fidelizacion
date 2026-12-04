import { scoped } from '#shared/db/scoped.js';

const COLUMNS = ['id', 'name', 'phone', 'birth_date', 'created_at'];

export function listCustomers(merchantId) {
    return scoped('customers', merchantId).select(COLUMNS).orderBy('created_at', 'desc');
}

export function findCustomerById(merchantId, id) {
    return scoped('customers', merchantId).where({ id }).first(COLUMNS);
}

/**
 * Búsqueda por celular (FID-19): el cliente y su tarjeta del programa activo.
 * La tarjeta puede faltar si el cliente es de un programa anterior.
 */
export function findCustomerWithCardByPhone(merchantId, phone) {
    return scoped('customers as cu', merchantId)
        .leftJoin('cards as c', function joinCard() {
            this.on('c.customer_id', 'cu.id').andOn('c.merchant_id', 'cu.merchant_id');
        })
        .leftJoin('loyalty_programs as p', function joinProgram() {
            this.on('p.id', 'c.program_id').andOn('p.merchant_id', 'c.merchant_id');
        })
        .where('cu.phone', phone)
        .orderByRaw('p.is_active DESC NULLS LAST')
        .first(
            'cu.id',
            'cu.name',
            'cu.phone',
            'cu.birth_date',
            'cu.source',
            'cu.created_at',
            'c.id as card_id',
            'c.current_stamps',
            'c.status as card_status',
            'c.reward_expires_at',
            'c.google_wallet_object_id',
            'p.stamps_required',
            'p.is_active as program_active'
        );
}
