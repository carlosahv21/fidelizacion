// Clientes inactivos y recordatorios de reactivación (FID-29 / FID-30).
import knex from '#config/knex.js';

/**
 * Tarjetas inactivas con lo necesario para el recordatorio. Inactiva: activa, sin
 * premio listo, cliente en la lista y N días (del programa) sin sello —o desde que
 * se creó la tarjeta si nunca recibió uno—. `merchantId` null = todos los comercios.
 */
export function inactiveCards({ merchantId = null, cardId = null } = {}) {
    const query = knex('cards as c')
        .join('customers as cu', function joinCustomer() {
            this.on('cu.id', 'c.customer_id').andOn('cu.merchant_id', 'c.merchant_id');
        })
        .join('loyalty_programs as p', function joinProgram() {
            this.on('p.id', 'c.program_id').andOn('p.merchant_id', 'c.merchant_id');
        })
        .join('merchants as m', 'm.id', 'c.merchant_id')
        .where('p.is_active', true)
        .where('c.status', 'active')
        .whereNull('cu.deleted_at')
        .whereRaw('c.current_stamps < p.stamps_required')
        .whereRaw('coalesce(c.last_stamp_at, c.created_at) <= now() - make_interval(days => p.inactive_days)')
        .select(
            'c.id',
            'c.merchant_id',
            'c.current_stamps',
            'c.google_wallet_object_id',
            'cu.name as customer_name',
            'cu.no_reminders',
            'p.stamps_required',
            'p.reward_description',
            'p.inactive_days',
            'p.reactivation_enabled',
            'p.reactivation_message',
            'p.reactivation_message_empty',
            'm.name as merchant_name',
            knex.raw('coalesce(c.last_stamp_at, c.created_at) AS last_activity_at'),
            knex.raw('floor(extract(epoch FROM now() - coalesce(c.last_stamp_at, c.created_at)) / 86400)::int AS days_inactive'),
            knex.raw(`(SELECT count(*)::int FROM reactivation_messages rm
                        WHERE rm.card_id = c.id AND rm.status = 'sent'
                          AND rm.last_activity_at = coalesce(c.last_stamp_at, c.created_at)) AS sent_in_episode`),
            knex.raw(`(SELECT max(rm.created_at) FROM reactivation_messages rm
                        WHERE rm.card_id = c.id AND rm.status = 'sent') AS last_sent_at`)
        );
    if (merchantId) query.where('c.merchant_id', merchantId);
    if (cardId) query.where('c.id', cardId);
    return query;
}

/** Reserva el recordatorio: false si ya existe (otro proceso lo envió). */
export async function reserveMessage({ merchantId, cardId, lastActivityAt, sequence, source, userId }) {
    const rows = await knex('reactivation_messages')
        .insert({
            merchant_id: merchantId,
            card_id: cardId,
            last_activity_at: lastActivityAt,
            sequence,
            source,
            sent_by: userId ?? null,
            status: 'sent',
        })
        .onConflict(['card_id', 'last_activity_at', 'sequence'])
        .ignore()
        .returning('id');
    return rows[0]?.id ?? null;
}

/** Google falló: se borra la reserva para que se reintente en la próxima vuelta. */
export function releaseMessage(id) {
    return knex('reactivation_messages').where({ id }).del();
}
