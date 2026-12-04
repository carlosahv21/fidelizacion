import { scoped } from '#shared/db/scoped.js';

const COLUMNS = ['id', 'name', 'phone', 'birth_date', 'created_at'];

export function findCustomerById(merchantId, id) {
    return scoped('customers', merchantId).where({ id }).first(COLUMNS);
}

// ── Clientes con su tarjeta del programa activo (FID-19) ───────────────

/** Tarjetas del programa ACTIVO del comercio (subconsulta para unir a clientes). */
function activeProgramCards(merchantId) {
    return scoped('cards as ac', merchantId)
        .join('loyalty_programs as ap', function joinProgram() {
            this.on('ap.id', 'ac.program_id').andOn('ap.merchant_id', 'ac.merchant_id');
        })
        .where('ap.is_active', true)
        .select(
            'ac.customer_id',
            'ac.id as card_id',
            'ac.current_stamps',
            'ac.status as card_status',
            'ac.reward_expires_at',
            'ac.google_wallet_object_id',
            'ap.stamps_required'
        );
}

/** Clientes del comercio con su tarjeta (null si no tienen en el programa activo). */
function customersWithCard(merchantId) {
    return scoped('customers as cu', merchantId)
        .leftJoin(activeProgramCards(merchantId).as('c'), 'c.customer_id', 'cu.id')
        .select(
            'cu.id',
            'cu.name',
            'cu.phone',
            'cu.birth_date',
            'cu.source',
            'cu.created_at',
            'c.card_id',
            'c.current_stamps',
            'c.card_status',
            'c.reward_expires_at',
            'c.google_wallet_object_id',
            'c.stamps_required'
        );
}

/** Lista para el panel, los más recientes primero. El tope evita respuestas enormes (FID-28 pagina). */
export function listCustomersWithCard(merchantId, limit = 500) {
    return customersWithCard(merchantId).orderBy('cu.created_at', 'desc').limit(limit);
}
