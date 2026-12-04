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

// Búsqueda sin tildes ni mayúsculas (no requiere la extensión unaccent).
const ACCENTS_FROM = 'áéíóúüñÁÉÍÓÚÜÑ';
const ACCENTS_TO = 'aeiouunAEIOUUN';
const plain = (text) =>
    text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Filtro por nombre (sin tildes) o por dígitos del celular (desde 3 dígitos). */
function applySearch(query, q) {
    const term = plain(q || '');
    if (!term) return query;
    const digits = term.replace(/\D/g, '');
    return query.where(function search() {
        this.whereRaw('lower(translate(cu.name, ?, ?)) LIKE ?', [ACCENTS_FROM, ACCENTS_TO, `%${term.replace(/[%_\\]/g, '')}%`]);
        if (digits.length >= 3) this.orWhere('cu.phone', 'like', `%${digits}%`);
    });
}

/**
 * Página de clientes para el panel, los más recientes primero.
 * @returns {Promise<{ rows: object[], total: number }>}
 */
export async function listCustomersPage(merchantId, { q, page, pageSize }) {
    const rows = await applySearch(customersWithCard(merchantId), q)
        .orderBy('cu.created_at', 'desc')
        .orderBy('cu.id')
        .limit(pageSize)
        .offset((page - 1) * pageSize);

    const countRow = await applySearch(scoped('customers as cu', merchantId), q).count('* as total').first();
    return { rows, total: Number(countRow?.total ?? 0) };
}
