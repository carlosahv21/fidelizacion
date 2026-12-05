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
                    coalesce(sum(quantity) FILTER (WHERE type IN ('stamp', 'migration')), 0)::int AS stamps_total,
                    (array_agg(id) FILTER (WHERE type = 'redemption'))[1] AS redemption_id,
                    (array_agg(user_id) FILTER (WHERE type = 'redemption'))[1] AS redeemed_by,
                    max(created_at) FILTER (WHERE type = 'redemption') AS redeemed_at
               FROM c
              GROUP BY card_id, cycle_no
         )
         SELECT cy.*,
                (SELECT coalesce(sum(c2.quantity), 0)::int FROM c c2
                  WHERE c2.card_id = cy.card_id AND c2.cycle_no = cy.cycle_no
                    AND c2.type IN ('stamp', 'migration') AND c2.user_id = cy.redeemed_by) AS stamps_by_redeemer,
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

/**
 * Movimientos vigentes (sin los "deshacer" ni lo deshecho) de los últimos
 * `days` días, del más antiguo al más reciente.
 */
export function validTransactions(merchantId, days) {
    return scoped('card_transactions as t', merchantId)
        .whereNull('t.reverses_transaction_id')
        .whereNotExists(function undone() {
            this.select(knex.raw('1')).from('card_transactions as r').whereRaw('r.reverses_transaction_id = t.id');
        })
        .whereIn('t.type', ['stamp', 'redemption', 'migration'])
        .where('t.created_at', '>=', knex.raw('now() - make_interval(days => ?)', [days]))
        .orderBy('t.created_at')
        .select('t.id', 't.card_id', 't.type', 't.quantity', 't.user_id', 't.origin', 't.flag', 't.created_at', 't.metadata', knex.raw('(t.photo_path IS NOT NULL) AS has_photo'));
}

/** Sellos que alguien deshizo: quién los había dado y cuándo. */
export function undoneStamps(merchantId, days) {
    return scoped('card_transactions as r', merchantId)
        .join('card_transactions as o', function joinOriginal() {
            this.on('o.id', 'r.reverses_transaction_id').andOn('o.merchant_id', 'r.merchant_id');
        })
        .where('o.type', 'stamp')
        .whereNotNull('o.user_id')
        .where('o.created_at', '>=', knex.raw('now() - make_interval(days => ?)', [days]))
        .select('o.user_id', 'o.created_at', 'r.created_at as undone_at');
}

/** Tarjetas con su cliente y las reglas del programa. */
export function cardsWithCustomers(merchantId) {
    return scoped('cards as c', merchantId)
        .join('customers as cu', function joinCustomer() {
            this.on('cu.id', 'c.customer_id').andOn('cu.merchant_id', 'c.merchant_id');
        })
        .join('loyalty_programs as p', function joinProgram() {
            this.on('p.id', 'c.program_id').andOn('p.merchant_id', 'c.merchant_id');
        })
        .select(
            'c.id',
            'c.customer_id',
            'cu.name as customer_name',
            'cu.anonymized_at as customer_anonymized_at',
            'cu.created_at as customer_created_at',
            'p.stamp_mode',
            'p.max_stamps_per_day',
            'p.stamps_required'
        );
}

/** Clientes registrados en los últimos `days` días (por QR o desde el panel). */
export function recentCustomers(merchantId, days) {
    return scoped('customers as cu', merchantId)
        .whereNull('cu.anonymized_at')
        .where('cu.created_at', '>=', knex.raw('now() - make_interval(days => ?)', [days]))
        .orderBy('cu.created_at')
        .select('cu.id', 'cu.name', 'cu.phone', 'cu.source', 'cu.consent_registered_by', 'cu.created_at');
}

export function teamMembers(merchantId) {
    return scoped('users', merchantId).select('id', 'name', 'role');
}

export function merchantHours(merchantId) {
    return knex('merchants').where({ id: merchantId }).first('opening_time', 'closing_time');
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
