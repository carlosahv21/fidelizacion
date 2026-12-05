// Panel de superadministrador (FID-35): datos de TODOS los comercios.
//
// Excepción explícita a la regla de scoped(): estas funciones leen cualquier
// comercio y solo las usa el dominio admin, montado en /api/admin con
// requireRole(SUPERADMIN). Ninguna ruta de comercio debe importar este archivo.
import knex from '#config/knex.js';
import { APP_TIMEZONE, ROLES } from '@rebono/shared';

const TZ = APP_TIMEZONE;

/** Movimiento válido: no es un ajuste que deshace ni fue deshecho. */
const VALID_T = `t.reverses_transaction_id IS NULL
    AND NOT EXISTS (SELECT 1 FROM card_transactions r WHERE r.reverses_transaction_id = t.id)`;

// Cifras por comercio (subconsultas sobre m.id).
const MERCHANT_STATS = `
    (SELECT count(*) FROM customers cu WHERE cu.merchant_id = m.id AND cu.deleted_at IS NULL AND cu.anonymized_at IS NULL)::int AS customers,
    (SELECT count(*) FROM cards c WHERE c.merchant_id = m.id AND c.google_wallet_object_id IS NOT NULL)::int AS wallet_cards,
    (SELECT coalesce(sum(t.quantity), 0) FROM card_transactions t
        WHERE t.merchant_id = m.id AND t.type = 'stamp' AND t.created_at >= now() - interval '30 days' AND ${VALID_T})::int AS stamps_30d,
    (SELECT max(t.created_at) FROM card_transactions t WHERE t.merchant_id = m.id) AS last_activity_at`;

const OWNER_LATERAL = `LEFT JOIN LATERAL (
        SELECT u.id, u.name, u.email, u.phone FROM users u
         WHERE u.merchant_id = m.id AND u.role = 'owner'
         ORDER BY u.is_active DESC, u.created_at LIMIT 1
    ) o ON true`;

// ── Comercios ─────────────────────────────────────────────────────────

/** Lista paginada con búsqueda (nombre del comercio, dueño o correo) y filtro por estado. */
export async function listMerchantsAll({ search, status, limit, offset }) {
    const where = ['true'];
    const params = [];
    if (status) {
        where.push('m.status = ?');
        params.push(status);
    }
    if (search) {
        where.push('(m.name ILIKE ? OR o.name ILIKE ? OR o.email ILIKE ?)');
        const like = `%${search.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
        params.push(like, like, like);
    }
    const filter = where.join(' AND ');

    const { rows } = await knex.raw(
        `SELECT m.id, m.name, m.slug, m.status, m.created_at, m.suspended_reason,
                o.name AS owner_name, o.email AS owner_email, o.phone AS owner_phone,
                ${MERCHANT_STATS}
           FROM merchants m ${OWNER_LATERAL}
          WHERE ${filter}
          ORDER BY m.created_at DESC
          LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );
    const { rows: count } = await knex.raw(`SELECT count(*)::int AS total FROM merchants m ${OWNER_LATERAL} WHERE ${filter}`, params);
    return { rows, total: count[0].total };
}

export async function findMerchantAll(merchantId) {
    const { rows } = await knex.raw(
        `SELECT m.id, m.name, m.slug, m.status, m.category, m.phone, m.address, m.city, m.instagram,
                m.created_at, m.suspended_reason, m.suspended_at,
                o.id AS owner_id, o.name AS owner_name, o.email AS owner_email, o.phone AS owner_phone,
                ${MERCHANT_STATS},
                (SELECT coalesce(sum(t.quantity), 0) FROM card_transactions t
                    WHERE t.merchant_id = m.id AND t.type = 'redemption' AND t.created_at >= now() - interval '30 days' AND ${VALID_T})::int AS redemptions_30d,
                (SELECT count(*) FROM cards c JOIN loyalty_programs p ON p.id = c.program_id
                    WHERE c.merchant_id = m.id AND p.is_active AND c.status = 'active' AND c.current_stamps >= p.stamps_required)::int AS rewards_ready
           FROM merchants m ${OWNER_LATERAL}
          WHERE m.id = ?`,
        [merchantId]
    );
    return rows[0] ?? null;
}

export function activeProgramAll(merchantId) {
    return knex('loyalty_programs')
        .where({ merchant_id: merchantId, is_active: true })
        .first('id', 'name', 'stamps_required', 'reward_description', 'stamp_mode', 'reward_expiry_days', 'created_at', 'wallet_sync_status');
}

export function teamAll(merchantId) {
    return knex('users')
        .where({ merchant_id: merchantId })
        .orderByRaw("role = 'owner' DESC, created_at")
        .select('id', 'name', 'email', 'role', 'phone', 'is_active', 'must_change_password', 'last_login_at', 'created_at', knex.raw('(locked_until > now()) AS is_locked'));
}

export function findOwnerAll(merchantId) {
    return knex('users')
        .where({ merchant_id: merchantId, role: ROLES.OWNER })
        .orderByRaw('is_active DESC, created_at')
        .first('id', 'name', 'email');
}

export function setMerchantStatus(trx, merchantId, { status, reason }) {
    return trx('merchants')
        .where({ id: merchantId })
        .update({
            status,
            suspended_reason: status === 'suspended' ? reason : null,
            suspended_at: status === 'suspended' ? trx.fn.now() : null,
            updated_at: trx.fn.now(),
        });
}

/** Al restablecer la contraseña también se quita el bloqueo por intentos fallidos. */
export function unlockUser(trx, userId) {
    return trx('users').where({ id: userId }).update({ failed_login_count: 0, locked_until: null });
}

// ── Incidencias ───────────────────────────────────────────────────────

const INCIDENT_COUNTS = `
    (SELECT count(*) FROM cards c WHERE c.merchant_id = m.id AND c.wallet_sync_status = 'error')::int AS card_errors,
    (SELECT count(*) FROM cards c WHERE c.merchant_id = m.id AND c.wallet_sync_status = 'pending')::int AS cards_pending,
    (SELECT count(*) FROM loyalty_programs p WHERE p.merchant_id = m.id AND p.wallet_sync_status = 'error')::int AS program_errors,
    (SELECT count(*) FROM wallet_notifications n WHERE n.merchant_id = m.id AND n.status IN ('failed', 'discarded')
        AND n.created_at >= now() - interval '30 days')::int AS wallet_notices_failed,
    (SELECT count(*) FROM reactivation_messages rm WHERE rm.merchant_id = m.id AND rm.status = 'failed'
        AND rm.created_at >= now() - interval '30 days')::int AS reminders_failed,
    (SELECT count(*) FROM users u WHERE u.merchant_id = m.id AND u.locked_until > now())::int AS locked_users`;

/** Comercios con al menos una incidencia, con sus conteos. */
export async function incidentsByMerchantAll() {
    const { rows } = await knex.raw(
        `SELECT * FROM (
            SELECT m.id, m.name, m.status, ${INCIDENT_COUNTS} FROM merchants m
         ) x
         WHERE card_errors + program_errors + wallet_notices_failed + reminders_failed + locked_users > 0
         ORDER BY card_errors + program_errors DESC, name`
    );
    return rows;
}

export async function incidentsOfMerchantAll(merchantId) {
    const { rows } = await knex.raw(`SELECT ${INCIDENT_COUNTS} FROM merchants m WHERE m.id = ?`, [merchantId]);
    const counts = rows[0];
    const lastErrors = await knex('cards')
        .where({ merchant_id: merchantId, wallet_sync_status: 'error' })
        .orderBy('wallet_pending_since', 'desc')
        .limit(5)
        .select('id', 'wallet_sync_error', 'wallet_pending_since');
    const lockedUsers = await knex('users')
        .where({ merchant_id: merchantId })
        .where('locked_until', '>', knex.fn.now())
        .select('name', 'email', 'locked_until');
    return { ...counts, lastErrors, lockedUsers };
}

export function pendingCardIdsAll(merchantId, limit) {
    return knex('cards').where({ merchant_id: merchantId, wallet_sync_status: 'pending' }).orderBy('wallet_next_retry_at').limit(limit).pluck('id');
}

export function pendingProgramIdsAll(merchantId, limit) {
    return knex('loyalty_programs').where({ merchant_id: merchantId, wallet_sync_status: 'pending' }).limit(limit).pluck('id');
}

// ── Métricas globales ─────────────────────────────────────────────────

export async function globalMetrics() {
    const { rows } = await knex.raw(
        `WITH b AS (SELECT (date_trunc('day', now() AT TIME ZONE :tz) AT TIME ZONE :tz) AS today)
         SELECT
            (SELECT count(*) FROM merchants WHERE status = 'active')::int AS merchants_active,
            (SELECT count(*) FROM merchants WHERE status = 'suspended')::int AS merchants_suspended,
            (SELECT count(*) FROM merchants WHERE created_at >= now() - interval '30 days')::int AS merchants_new_30d,
            (SELECT count(*) FROM customers WHERE deleted_at IS NULL AND anonymized_at IS NULL)::int AS customers,
            (SELECT count(*) FROM cards WHERE google_wallet_object_id IS NOT NULL)::int AS wallet_cards,
            coalesce(sum(t.quantity) FILTER (WHERE t.type = 'stamp' AND t.created_at >= b.today), 0)::int AS stamps_today,
            coalesce(sum(t.quantity) FILTER (WHERE t.type = 'stamp' AND t.created_at >= b.today - interval '6 days'), 0)::int AS stamps_7d,
            coalesce(sum(t.quantity) FILTER (WHERE t.type = 'stamp'), 0)::int AS stamps_30d,
            count(*) FILTER (WHERE t.type = 'redemption' AND t.created_at >= b.today)::int AS redemptions_today,
            count(*) FILTER (WHERE t.type = 'redemption' AND t.created_at >= b.today - interval '6 days')::int AS redemptions_7d,
            count(*) FILTER (WHERE t.type = 'redemption')::int AS redemptions_30d
         FROM b
         LEFT JOIN card_transactions t
           ON t.created_at >= b.today - interval '29 days'
          AND t.type IN ('stamp', 'redemption')
          AND ${VALID_T}
         GROUP BY b.today`,
        { tz: TZ }
    );
    return rows[0];
}

/** Últimos 30 días (fecha local): comercios nuevos y sellos por día. */
export async function dailySeries() {
    const { rows } = await knex.raw(
        `WITH days AS (
            SELECT generate_series((now() AT TIME ZONE :tz)::date - 29, (now() AT TIME ZONE :tz)::date, interval '1 day')::date AS day
         ),
         m AS (SELECT (created_at AT TIME ZONE :tz)::date AS day, count(*)::int AS n FROM merchants GROUP BY 1),
         s AS (
            SELECT (t.created_at AT TIME ZONE :tz)::date AS day, sum(t.quantity)::int AS n
              FROM card_transactions t
             WHERE t.type = 'stamp' AND t.created_at >= now() - interval '31 days' AND ${VALID_T}
             GROUP BY 1
         )
         SELECT days.day::text AS day, coalesce(m.n, 0) AS merchants, coalesce(s.n, 0) AS stamps
           FROM days LEFT JOIN m USING (day) LEFT JOIN s USING (day)
          ORDER BY days.day`,
        { tz: TZ }
    );
    return rows;
}

/** Comercios activos sin movimientos en `days` días (o nunca, si se registraron antes). */
export async function inactiveMerchantsAll(days) {
    const { rows } = await knex.raw(
        `SELECT * FROM (
            SELECT m.id, m.name, m.created_at, o.name AS owner_name, o.email AS owner_email, o.phone AS owner_phone,
                   (SELECT max(t.created_at) FROM card_transactions t WHERE t.merchant_id = m.id) AS last_activity_at
              FROM merchants m ${OWNER_LATERAL}
             WHERE m.status = 'active'
         ) x
         WHERE coalesce(last_activity_at, created_at) < now() - make_interval(days => ?)
         ORDER BY coalesce(last_activity_at, created_at)`,
        [days]
    );
    return rows;
}

// ── Avisos de Rebono ──────────────────────────────────────────────────

export function listNotices({ limit }) {
    return knex('notifications as n')
        .leftJoin('merchants as m', 'm.id', 'n.merchant_id')
        .where('n.kind', 'rebono')
        .orderBy('n.created_at', 'desc')
        .limit(limit)
        .select(
            'n.id',
            'n.title',
            'n.body',
            'n.link',
            'n.audience',
            'n.merchant_id',
            'm.name as merchant_name',
            'n.created_at',
            knex.raw('(SELECT count(*) FROM notification_reads r WHERE r.notification_id = n.id)::int AS reads')
        );
}

export function findNotice(id) {
    return knex('notifications').where({ id, kind: 'rebono' }).first('id', 'title', 'merchant_id');
}

export function deleteNotice(trx, id) {
    return trx('notifications').where({ id, kind: 'rebono' }).del();
}

export function merchantExists(merchantId) {
    return knex('merchants').where({ id: merchantId }).first('id', 'name');
}

// ── Registro de acciones ──────────────────────────────────────────────

export function insertAction(trx, { adminUserId, action, merchantId = null, detail = {} }) {
    return trx('admin_actions').insert({ admin_user_id: adminUserId, action, merchant_id: merchantId, detail });
}

export async function listActions({ action, merchantId, limit, offset }) {
    const base = knex('admin_actions as a')
        .modify((q) => {
            if (action) q.where('a.action', action);
            if (merchantId) q.where('a.merchant_id', merchantId);
        });
    const rows = await base
        .clone()
        .leftJoin('users as u', 'u.id', 'a.admin_user_id')
        .leftJoin('merchants as m', 'm.id', 'a.merchant_id')
        .orderBy('a.created_at', 'desc')
        .limit(limit)
        .offset(offset)
        .select('a.id', 'a.action', 'a.detail', 'a.created_at', 'a.merchant_id', 'm.name as merchant_name', 'u.name as admin_name');
    const [{ total }] = await base.clone().count('* as total');
    return { rows, total: Number(total) };
}
