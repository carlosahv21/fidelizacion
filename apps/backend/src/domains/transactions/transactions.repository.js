// Historial de movimientos (FID-24). Una fila por movimiento "real": los ajustes
// que deshacen un sello o un canje no salen como fila, sino como "deshecho por…"
// en el movimiento original.
import knex from '#config/knex.js';
import { scoped } from '#shared/db/scoped.js';
import { APP_TIMEZONE } from '@rebono/shared';

const SORT_COLUMNS = {
    created_at: 't.created_at',
    customer: 'lower(cu.name)',
    type: 't.type',
    quantity: 't.quantity',
};

function baseQuery(merchantId) {
    return scoped('card_transactions as t', merchantId)
        .whereNull('t.reverses_transaction_id')
        .join('cards as c', function joinCard() {
            this.on('c.id', 't.card_id').andOn('c.merchant_id', 't.merchant_id');
        })
        .join('customers as cu', function joinCustomer() {
            this.on('cu.id', 'c.customer_id').andOn('cu.merchant_id', 'c.merchant_id');
        });
}

/** Inicio del día (hora de Colombia) de una fecha YYYY-MM-DD, `days` días después. */
const dayStart = (date, days = 0) =>
    knex.raw('((?::date + ?::int)::timestamp AT TIME ZONE ?)', [date, days, APP_TIMEZONE]);

const todayStart = (daysBack = 0) =>
    knex.raw("(date_trunc('day', now() AT TIME ZONE ?) - make_interval(days => ?)) AT TIME ZONE ?", [APP_TIMEZONE, daysBack, APP_TIMEZONE]);

/**
 * Filtros: cardId, type, userId ('system' = hechos por el sistema), range
 * (today | 7d | 30d | custom con from/to YYYY-MM-DD, ambos incluidos).
 */
function applyFilters(query, { cardId, type, userId, range, from, to }) {
    if (cardId) query.where('t.card_id', cardId);
    if (type) query.where('t.type', type);
    if (userId === 'system') query.whereNull('t.user_id');
    else if (userId) query.where('t.user_id', userId);

    if (range === 'today') query.where('t.created_at', '>=', todayStart(0));
    else if (range === '7d') query.where('t.created_at', '>=', todayStart(6));
    else if (range === '30d') query.where('t.created_at', '>=', todayStart(29));
    else if (range === 'custom') {
        if (from) query.where('t.created_at', '>=', dayStart(from));
        if (to) query.where('t.created_at', '<', dayStart(to, 1));
    }
    return query;
}

function selectRows(query) {
    return query
        .leftJoin('users as u', function joinUser() {
            this.on('u.id', 't.user_id').andOn('u.merchant_id', 't.merchant_id');
        })
        .leftJoin('card_transactions as r', 'r.reverses_transaction_id', 't.id')
        .leftJoin('users as ru', function joinUndoUser() {
            this.on('ru.id', 'r.user_id').andOn('ru.merchant_id', 'r.merchant_id');
        })
        .select(
            't.id',
            't.type',
            't.quantity',
            't.origin',
            't.flag',
            knex.raw('(t.photo_path IS NOT NULL) AS has_photo'),
            't.note',
            't.created_at',
            't.card_id',
            'cu.id as customer_id',
            'cu.name as customer_name',
            'cu.deleted_at as customer_deleted_at',
            'cu.anonymized_at as customer_anonymized_at',
            'u.name as user_name',
            'r.created_at as undone_at',
            'ru.name as undone_by'
        );
}

/** Página de movimientos. */
export async function listTransactionsPage(merchantId, filters, { sort, dir, page, pageSize }) {
    const column = SORT_COLUMNS[sort] ?? SORT_COLUMNS.created_at;
    const direction = dir === 'asc' ? 'ASC' : 'DESC';

    const rows = await selectRows(applyFilters(baseQuery(merchantId), filters))
        .orderByRaw(`${column} ${direction}`)
        .orderBy('t.id')
        .limit(pageSize)
        .offset((page - 1) * pageSize);

    const countRow = await applyFilters(baseQuery(merchantId), filters).count('* as total').first();
    return { rows, total: Number(countRow?.total ?? 0) };
}

/** Todos los movimientos con los filtros, para el CSV (tope de seguridad). */
export function listTransactionsForExport(merchantId, filters, limit = 20000) {
    return selectRows(applyFilters(baseQuery(merchantId), filters)).orderBy('t.created_at', 'desc').limit(limit);
}
