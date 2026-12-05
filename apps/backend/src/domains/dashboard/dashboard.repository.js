// Cifras del dashboard (FID-27). Todo se calcula en el momento sobre los datos
// del comercio; los sellos y canjes deshechos no cuentan.
import knex from '#config/knex.js';
import { scoped } from '#shared/db/scoped.js';
import { APP_TIMEZONE } from '@rebono/shared';

const TZ = APP_TIMEZONE;

// Inicio del periodo (hora local) y cuánto se corre hacia atrás para el anterior.
const RANGE_SQL = {
    today: { from: 'today', shift: '1 day' },
    '7d': { from: "today - interval '6 days'", shift: '7 days' },
    '30d': { from: "today - interval '29 days'", shift: '30 days' },
    month: { from: "date_trunc('month', now_local)", shift: '1 month' },
};

/**
 * Límites del periodo y del anterior equivalente (hasta la misma hora).
 * Este mes se compara con el mismo tramo del mes pasado.
 */
export async function periodBounds(range) {
    const { from, shift } = RANGE_SQL[range];
    const { rows } = await knex.raw(
        `WITH n AS (SELECT now() AT TIME ZONE :tz AS now_local, date_trunc('day', now() AT TIME ZONE :tz) AS today),
              b AS (SELECT ${from} AS from_l, now_local AS to_l FROM n)
         SELECT (from_l AT TIME ZONE :tz) AS "from",
                (to_l AT TIME ZONE :tz) AS "to",
                ((from_l - interval '${shift}') AT TIME ZONE :tz) AS "prevFrom",
                ((to_l - interval '${shift}') AT TIME ZONE :tz) AS "prevTo",
                from_l::date::text AS "fromDate",
                to_l::date::text AS "toDate"
           FROM b`,
        { tz: TZ }
    );
    return rows[0];
}

/** Movimientos válidos (sin los ajustes que deshacen, ni lo que fue deshecho) de una ventana. */
function validTransactions(merchantId, from, to) {
    return scoped('card_transactions as t', merchantId)
        .whereNull('t.reverses_transaction_id')
        .whereNotExists(function undone() {
            this.select(knex.raw('1')).from('card_transactions as r').whereRaw('r.reverses_transaction_id = t.id');
        })
        .where('t.created_at', '>=', from)
        .where('t.created_at', '<', to);
}

const localDay = knex.raw('((t.created_at AT TIME ZONE ?)::date)', [TZ]);

/** Sellos, visitas y canjes de una ventana. `userId` opcional: solo los de esa persona. */
export async function activityTotals(merchantId, from, to, userId = null) {
    const query = validTransactions(merchantId, from, to);
    if (userId) query.where('t.user_id', userId);
    const row = await query
        .select(
            knex.raw("coalesce(sum(t.quantity) FILTER (WHERE t.type = 'stamp'), 0)::int AS stamps"),
            knex.raw(
                "count(DISTINCT (t.card_id::text || ':' || ((t.created_at AT TIME ZONE ?)::date)::text)) FILTER (WHERE t.type = 'stamp')::int AS visits",
                [TZ]
            ),
            knex.raw("count(*) FILTER (WHERE t.type = 'redemption')::int AS redemptions")
        )
        .first();
    return row;
}

/** Clientes nuevos (los que siguen en la lista) de una ventana. */
export async function newCustomersCount(merchantId, from, to) {
    const row = await scoped('customers as cu', merchantId)
        .whereNull('cu.deleted_at')
        .where('cu.created_at', '>=', from)
        .where('cu.created_at', '<', to)
        .count('* as total')
        .first();
    return Number(row?.total ?? 0);
}

/** Foto de hoy: premios listos sin reclamar, clientes activos (sello en 30 días) y si ya hay clientes. */
export async function snapshot(merchantId) {
    const cards = await scoped('cards as c', merchantId)
        .join('loyalty_programs as p', function joinProgram() {
            this.on('p.id', 'c.program_id').andOn('p.merchant_id', 'c.merchant_id');
        })
        .join('customers as cu', function joinCustomer() {
            this.on('cu.id', 'c.customer_id').andOn('cu.merchant_id', 'c.merchant_id');
        })
        .where('p.is_active', true)
        .whereNull('cu.deleted_at')
        .select(
            knex.raw('count(*) FILTER (WHERE c.current_stamps >= p.stamps_required)::int AS "rewardsReady"'),
            knex.raw("count(*) FILTER (WHERE c.last_stamp_at >= now() - interval '30 days')::int AS \"activeCustomers\""),
            // FID-29: misma regla que el filtro "Inactivos" de Clientes.
            knex.raw(`count(*) FILTER (WHERE c.status = 'active' AND c.current_stamps < p.stamps_required
                AND coalesce(c.last_stamp_at, c.created_at) <= now() - make_interval(days => p.inactive_days))::int AS "inactiveCustomers"`)
        )
        .first();
    const customers = await scoped('customers as cu', merchantId).whereNull('cu.deleted_at').count('* as total').first();
    return { ...cards, hasCustomers: Number(customers?.total ?? 0) > 0 };
}

/** Sellos y visitas por día (fecha local). */
export function activityByDay(merchantId, from, to) {
    return validTransactions(merchantId, from, to)
        .where('t.type', 'stamp')
        .select(
            knex.raw('?::text AS day', [localDay]),
            knex.raw('sum(t.quantity)::int AS stamps'),
            knex.raw('count(DISTINCT t.card_id)::int AS visits')
        )
        .groupByRaw('1');
}

/** Registros por día y por origen (QR o panel). */
export function signupsByDay(merchantId, from, to) {
    return scoped('customers as cu', merchantId)
        .whereNull('cu.deleted_at')
        .where('cu.created_at', '>=', from)
        .where('cu.created_at', '<', to)
        .select(
            knex.raw('((cu.created_at AT TIME ZONE ?)::date)::text AS day', [TZ]),
            knex.raw("count(*) FILTER (WHERE cu.source = 'qr')::int AS qr"),
            knex.raw("count(*) FILTER (WHERE cu.source <> 'qr')::int AS panel")
        )
        .groupByRaw('1');
}

/** Sellos por hora del día (hora local). */
export function stampsByHour(merchantId, from, to) {
    return validTransactions(merchantId, from, to)
        .where('t.type', 'stamp')
        .select(knex.raw('extract(hour FROM t.created_at AT TIME ZONE ?)::int AS hour', [TZ]), knex.raw('sum(t.quantity)::int AS stamps'))
        .groupByRaw('1');
}

/** Los clientes con más sellos en el periodo. */
export function topCustomers(merchantId, from, to, limit = 5) {
    return validTransactions(merchantId, from, to)
        .where('t.type', 'stamp')
        .join('cards as c', function joinCard() {
            this.on('c.id', 't.card_id').andOn('c.merchant_id', 't.merchant_id');
        })
        .join('customers as cu', function joinCustomer() {
            this.on('cu.id', 'c.customer_id').andOn('cu.merchant_id', 'c.merchant_id');
        })
        .select('cu.id', 'cu.name', 'cu.deleted_at', 'cu.anonymized_at', knex.raw('sum(t.quantity)::int AS stamps'))
        .groupBy('cu.id')
        .orderBy('stamps', 'desc')
        .orderBy('cu.name')
        .limit(limit);
}

/** Sellos y canjes por persona del equipo (no incluye lo que hizo el sistema). */
export function activityByUser(merchantId, from, to) {
    return validTransactions(merchantId, from, to)
        .whereNotNull('t.user_id')
        .join('users as u', function joinUser() {
            this.on('u.id', 't.user_id').andOn('u.merchant_id', 't.merchant_id');
        })
        .select(
            'u.id',
            'u.name',
            knex.raw("coalesce(sum(t.quantity) FILTER (WHERE t.type = 'stamp'), 0)::int AS stamps"),
            knex.raw("count(*) FILTER (WHERE t.type = 'redemption')::int AS redemptions")
        )
        .groupBy('u.id')
        .orderBy('stamps', 'desc')
        .orderBy('u.name');
}

/**
 * FID-30: clientes "recuperados" en la ventana: recibieron un sello (vigente) en
 * ella, dentro de los RECOVERY_WINDOW_DAYS días siguientes a un recordatorio.
 */
export async function recoveredCustomers(merchantId, from, to, windowDays) {
    const row = await scoped('reactivation_messages as rm', merchantId)
        .where('rm.status', 'sent')
        .whereExists(function stampAfter() {
            this.select(knex.raw('1'))
                .from('card_transactions as t')
                .whereRaw('t.card_id = rm.card_id')
                .where('t.type', 'stamp')
                .whereNull('t.reverses_transaction_id')
                .whereNotExists(function undone() {
                    this.select(knex.raw('1')).from('card_transactions as r').whereRaw('r.reverses_transaction_id = t.id');
                })
                .whereRaw('t.created_at > rm.created_at')
                .whereRaw('t.created_at <= rm.created_at + make_interval(days => ?)', [windowDays])
                .where('t.created_at', '>=', from)
                .where('t.created_at', '<', to);
        })
        .countDistinct('rm.card_id as total')
        .first();
    return Number(row?.total ?? 0);
}
