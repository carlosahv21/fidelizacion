// Notificaciones del panel (FID-48).
//
// notifications no se consulta con scoped(): además de las del comercio están
// los avisos de Rebono (merchant_id NULL), que ven todos. Por eso cada consulta
// de lectura pasa por visibleTo(), que SIEMPRE filtra por el comercio del usuario.
import knex from '#config/knex.js';
import { requireMerchantId } from '#shared/db/scoped.js';
import { NOTIFICATION_AUDIENCES, ROLES } from '@rebono/shared';

/** Lo que puede ver un usuario: lo de su comercio y lo de Rebono; el empleado, solo lo dirigido a todos. */
function visibleTo(query, { merchantId, role }) {
    requireMerchantId(merchantId);
    query.where((q) => q.where('n.merchant_id', merchantId).orWhereNull('n.merchant_id'));
    if (role !== ROLES.OWNER) query.where('n.audience', NOTIFICATION_AUDIENCES.ALL);
    return query;
}

const unread = (userId) =>
    function notRead() {
        this.select(knex.raw('1')).from('notification_reads as r').whereRaw('r.notification_id = n.id').where('r.user_id', userId);
    };

export function listForUser(viewer, { limit, offset }) {
    return visibleTo(knex('notifications as n'), viewer)
        .leftJoin('notification_reads as r', function joinRead() {
            this.on('r.notification_id', 'n.id').andOn('r.user_id', knex.raw('?', [viewer.userId]));
        })
        .orderBy('n.updated_at', 'desc')
        .orderBy('n.id')
        .limit(limit)
        .offset(offset)
        .select('n.id', 'n.kind', 'n.title', 'n.body', 'n.link', 'n.count', 'n.created_at', 'n.updated_at', 'r.read_at');
}

export async function countForUser(viewer) {
    const row = await visibleTo(knex('notifications as n'), viewer).count('* as total').first();
    return Number(row?.total ?? 0);
}

export async function unreadCountForUser(viewer) {
    const row = await visibleTo(knex('notifications as n'), viewer).whereNotExists(unread(viewer.userId)).count('* as total').first();
    return Number(row?.total ?? 0);
}

/** Marca una como leída. Devuelve false si no existe o el usuario no la puede ver. */
export async function markRead(viewer, notificationId) {
    const found = await visibleTo(knex('notifications as n'), viewer).where('n.id', notificationId).first('n.id');
    if (!found) return false;
    await knex('notification_reads').insert({ notification_id: notificationId, user_id: viewer.userId }).onConflict(['notification_id', 'user_id']).ignore();
    return true;
}

export async function markAllRead(viewer) {
    const ids = visibleTo(knex('notifications as n'), viewer)
        .whereNotExists(unread(viewer.userId))
        .select('n.id as notification_id', knex.raw('?::uuid as user_id', [viewer.userId]));
    const { rowCount } = await knex.raw('INSERT INTO notification_reads (notification_id, user_id) ? ON CONFLICT DO NOTHING', [ids]);
    return rowCount ?? 0;
}

/** Marca como leída, para un usuario, la notificación del comercio con esa clave (si existe). */
export async function markReadByKey(merchantId, dedupeKey, userId) {
    requireMerchantId(merchantId);
    const row = await knex('notifications').where({ merchant_id: merchantId, dedupe_key: dedupeKey }).first('id');
    if (!row) return;
    await knex('notification_reads').insert({ notification_id: row.id, user_id: userId }).onConflict(['notification_id', 'user_id']).ignore();
}

/**
 * Crea o actualiza (por merchant_id + dedupe_key) en una sola sentencia.
 *   mode 'replace'   → si ya existe, actualiza título, texto y enlace (sigue leída si ya lo estaba).
 *   mode 'increment' → suma `count` y la vuelve a poner arriba.
 *   mode 'once'      → si ya existe, no hace nada.
 * Devuelve { id, count, created } o null si no se tocó nada.
 */
export async function upsert(row, mode) {
    const target = row.merchant_id ? '(merchant_id, dedupe_key) WHERE merchant_id IS NOT NULL' : '(dedupe_key) WHERE merchant_id IS NULL';
    const onConflict = {
        replace: 'DO UPDATE SET title = EXCLUDED.title, body = EXCLUDED.body, link = EXCLUDED.link',
        increment: 'DO UPDATE SET count = notifications.count + EXCLUDED.count, updated_at = now()',
        once: 'DO NOTHING',
    }[mode];
    const { rows } = await knex.raw(
        `INSERT INTO notifications (merchant_id, audience, kind, title, body, link, dedupe_key, count)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT ${target} ${onConflict}
         RETURNING id, count, (xmax = 0) AS created`,
        [row.merchant_id, row.audience, row.kind, row.title, row.body, row.link, row.dedupe_key, row.count]
    );
    return rows[0] ?? null;
}

export function setTitle(id, title) {
    return knex('notifications').where({ id }).update({ title });
}

/** Al subir el conteo vuelve a quedar sin leer para todos. */
export function clearReads(id) {
    return knex('notification_reads').where({ notification_id: id }).del();
}

export function purgeOlderThan(days) {
    return knex('notifications').where('updated_at', '<', knex.raw('now() - make_interval(days => ?)', [days])).del();
}

/** Comercios activos (para los procesos que recorren todos). */
export function activeMerchantIds() {
    return knex('merchants').where({ status: 'active' }).pluck('id');
}

// ── Resúmenes para los procesos programados (todos los comercios) ─────

/** Tarjetas activas del programa activo, de clientes que no están en la papelera. */
function activeCardsAllMerchants() {
    return knex('cards as c')
        .join('loyalty_programs as p', function joinProgram() {
            this.on('p.id', 'c.program_id').andOn('p.merchant_id', 'c.merchant_id');
        })
        .join('customers as cu', function joinCustomer() {
            this.on('cu.id', 'c.customer_id').andOn('cu.merchant_id', 'c.merchant_id');
        })
        .join('merchants as m', 'm.id', 'c.merchant_id')
        .where('m.status', 'active')
        .where('p.is_active', true)
        .where('c.status', 'active')
        .whereNull('cu.deleted_at');
}

/** Por comercio: premios listos que vencen dentro de `days` días. */
export function expiringRewardsByMerchant(days) {
    return activeCardsAllMerchants()
        .whereNotNull('c.reward_expires_at')
        .where('c.reward_expires_at', '>', knex.fn.now())
        .where('c.reward_expires_at', '<=', knex.raw('now() + make_interval(days => ?)', [days]))
        .groupBy('c.merchant_id')
        .select('c.merchant_id', knex.raw('count(*)::int AS total'));
}

/**
 * Por comercio: clientes que pasaron a "Sin venir" en los últimos 7 días y siguen
 * así (misma regla que el filtro de Clientes, FID-29).
 */
export function newlyInactiveByMerchant() {
    const since = 'coalesce(c.last_stamp_at, c.created_at) + make_interval(days => p.inactive_days)';
    return activeCardsAllMerchants()
        .whereRaw('c.current_stamps < p.stamps_required')
        .whereRaw(`${since} <= now()`)
        .whereRaw(`${since} > now() - interval '7 days'`)
        .groupBy('c.merchant_id')
        .select('c.merchant_id', knex.raw('count(*)::int AS total'));
}
