// "Actividad para revisar" (FID-25): reglas calculadas en el momento sobre el
// historial del comercio. Los sellos y canjes deshechos no cuentan.
import knex from '#config/knex.js';
import { scoped } from '#shared/db/scoped.js';
import { APP_TIMEZONE } from '@rebono/shared';

/**
 * Vueltas de tarjeta (de un canje o vencimiento al siguiente) con actividad en
 * los últimos `windowDays` días: sellos, primer y último sello, y el canje que
 * la cerró con quién lo hizo y cuántos de esos sellos dio esa misma persona.
 */
export async function cardCycles(merchantId, windowDays) {
    const { rows } = await knex.raw(
        `WITH recent_cards AS (
             SELECT DISTINCT card_id FROM card_transactions
              WHERE merchant_id = :m AND created_at >= now() - make_interval(days => :w)
         ),
         v AS (
             SELECT t.id, t.card_id, t.type, t.quantity, t.user_id, t.created_at
               FROM card_transactions t
              WHERE t.merchant_id = :m
                AND t.card_id IN (SELECT card_id FROM recent_cards)
                AND t.reverses_transaction_id IS NULL
                AND NOT EXISTS (SELECT 1 FROM card_transactions r WHERE r.reverses_transaction_id = t.id)
         ),
         c AS (
             SELECT v.*,
                    count(*) FILTER (WHERE v.type IN ('redemption', 'expiration')) OVER (
                        PARTITION BY v.card_id ORDER BY v.created_at, v.id
                        ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
                    ) AS cycle_no
               FROM v
         ),
         cy AS (
             SELECT card_id, cycle_no,
                    min(created_at) FILTER (WHERE type = 'stamp') AS first_stamp,
                    max(created_at) FILTER (WHERE type = 'stamp') AS last_stamp,
                    coalesce(sum(quantity) FILTER (WHERE type = 'stamp'), 0)::int AS stamps,
                    (array_agg(id) FILTER (WHERE type = 'redemption'))[1] AS redemption_id,
                    (array_agg(user_id) FILTER (WHERE type = 'redemption'))[1] AS redeemed_by,
                    max(created_at) FILTER (WHERE type = 'redemption') AS redeemed_at
               FROM c
              GROUP BY card_id, cycle_no
         )
         SELECT cy.*,
                (SELECT coalesce(sum(c2.quantity), 0)::int FROM c c2
                  WHERE c2.card_id = cy.card_id AND c2.cycle_no = cy.cycle_no
                    AND c2.type = 'stamp' AND c2.user_id = cy.redeemed_by) AS stamps_by_redeemer,
                -- Alguien más del equipo selló en el comercio durante esa vuelta
                EXISTS (
                    SELECT 1 FROM card_transactions o
                     WHERE o.merchant_id = :m AND o.type = 'stamp' AND o.user_id IS NOT NULL AND o.user_id <> cy.redeemed_by
                       AND o.created_at BETWEEN cy.first_stamp AND cy.redeemed_at
                ) AS others_active,
                p.stamps_required,
                cu.name AS customer_name,
                cu.anonymized_at AS customer_anonymized_at,
                ru.name AS redeemer_name,
                ru.role AS redeemer_role
           FROM cy
           JOIN cards ca ON ca.id = cy.card_id AND ca.merchant_id = :m
           JOIN loyalty_programs p ON p.id = ca.program_id AND p.merchant_id = ca.merchant_id
           JOIN customers cu ON cu.id = ca.customer_id AND cu.merchant_id = ca.merchant_id
           LEFT JOIN users ru ON ru.id = cy.redeemed_by AND ru.merchant_id = ca.merchant_id
          WHERE cy.first_stamp IS NOT NULL`,
        { m: merchantId, w: windowDays }
    );
    return rows;
}

/** Por persona y día: sus sellos que alguien deshizo (solo empleados). */
export async function undoneStampsByUserDay(merchantId, windowDays, minimum) {
    const { rows } = await knex.raw(
        `SELECT o.user_id, u.name AS user_name,
                ((o.created_at AT TIME ZONE :tz)::date)::text AS day,
                count(*)::int AS undone, max(r.created_at) AS last_at
           FROM card_transactions r
           JOIN card_transactions o ON o.id = r.reverses_transaction_id AND o.merchant_id = r.merchant_id
           JOIN users u ON u.id = o.user_id AND u.merchant_id = o.merchant_id
          WHERE r.merchant_id = :m AND o.type = 'stamp'
            AND o.created_at >= now() - make_interval(days => :w)
            AND u.role <> 'owner'
          GROUP BY o.user_id, u.name, 3
         HAVING count(*) > :min`,
        { m: merchantId, w: windowDays, tz: APP_TIMEZONE, min: minimum }
    );
    return rows;
}

/** Por persona y hora (hora local): sellos vigentes dados, cuando pasan de `limit`. Solo empleados. */
export async function stampBurstsByUserHour(merchantId, windowDays, limit) {
    const { rows } = await knex.raw(
        `SELECT t.user_id, u.name AS user_name,
                date_trunc('hour', t.created_at AT TIME ZONE :tz) AS hour_local,
                sum(t.quantity)::int AS stamps, max(t.created_at) AS last_at
           FROM card_transactions t
           JOIN users u ON u.id = t.user_id AND u.merchant_id = t.merchant_id
          WHERE t.merchant_id = :m AND t.type = 'stamp'
            AND t.reverses_transaction_id IS NULL
            AND NOT EXISTS (SELECT 1 FROM card_transactions r WHERE r.reverses_transaction_id = t.id)
            AND t.created_at >= now() - make_interval(days => :w)
            AND u.role <> 'owner'
          GROUP BY t.user_id, u.name, 3
         HAVING sum(t.quantity) > :limit`,
        { m: merchantId, w: windowDays, tz: APP_TIMEZONE, limit }
    );
    return rows;
}

/** Sellos y canjes que el dueño hizo sobre su propia tarjeta. */
export function selfStamps(merchantId, windowDays) {
    return scoped('card_transactions as t', merchantId)
        .join('cards as c', function joinCard() {
            this.on('c.id', 't.card_id').andOn('c.merchant_id', 't.merchant_id');
        })
        .join('customers as cu', function joinCustomer() {
            this.on('cu.id', 'c.customer_id').andOn('cu.merchant_id', 'c.merchant_id');
        })
        .leftJoin('users as u', function joinUser() {
            this.on('u.id', 't.user_id').andOn('u.merchant_id', 't.merchant_id');
        })
        .where('t.flag', 'self_stamp')
        .whereNull('t.reverses_transaction_id')
        .whereNotExists(function undone() {
            this.select(knex.raw('1')).from('card_transactions as r').whereRaw('r.reverses_transaction_id = t.id');
        })
        .where('t.created_at', '>=', knex.raw('now() - make_interval(days => ?)', [windowDays]))
        .select('t.id', 't.card_id', 't.type', 't.quantity', 't.created_at', 't.user_id', 'u.name as user_name', 'cu.name as customer_name');
}

/** Cuántos sellos pide el programa activo (para la regla de la hora). */
export async function activeProgramStamps(merchantId) {
    const row = await scoped('loyalty_programs', merchantId).where({ is_active: true }).orderBy('created_at', 'desc').first('stamps_required');
    return row?.stamps_required ?? null;
}

export async function reviewedKeys(merchantId) {
    return new Set(await scoped('fraud_alert_reviews', merchantId).pluck('alert_key'));
}

/** Guarda la revisión con una copia de la alerta. Si ya estaba revisada, no hace nada. */
export async function insertReview(merchantId, { alert, outcome, note, stampsRemoved }, userId) {
    const rows = await knex('fraud_alert_reviews')
        .insert({
            merchant_id: merchantId,
            alert_key: alert.key,
            reviewed_by: userId,
            outcome,
            note,
            stamps_removed: stampsRemoved,
            alert_kind: alert.kind,
            alert_title: alert.title,
            alert_detail: alert.detail.slice(0, 400),
            alert_at: alert.at,
        })
        .onConflict(['merchant_id', 'alert_key'])
        .ignore()
        .returning('id');
    return rows.length > 0;
}

/** Historial de "Revisadas", lo más reciente primero. */
export function listReviews(merchantId, limit = 100) {
    return scoped('fraud_alert_reviews as r', merchantId)
        .leftJoin('users as u', 'u.id', 'r.reviewed_by')
        .orderBy('r.reviewed_at', 'desc')
        .limit(limit)
        .select('r.id', 'r.alert_kind', 'r.alert_title', 'r.alert_detail', 'r.alert_at', 'r.outcome', 'r.note', 'r.stamps_removed', 'r.reviewed_at', 'u.name as reviewer_name');
}
