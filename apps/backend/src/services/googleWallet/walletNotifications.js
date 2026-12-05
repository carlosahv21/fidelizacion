// Notificaciones push en Google Wallet (FID-15).
//
// Se usa la API AddMessage del LoyaltyObject con TEXT_AND_NOTIFY: el mensaje
// queda en el detalle del pase y Google muestra una notificación en la pantalla
// de bloqueo. Google permite máximo 3 por pase cada 24 h; Rebono envía como
// mucho 2 por vuelta de la tarjeta (premio listo y recordatorio).
//
// Cada envío se registra en wallet_notifications con unique(card_id, kind, cycle):
// primero se reserva la fila y luego se llama a Google, así dos procesos nunca
// envían la misma notificación. Si Google falla queda 'failed' y se reintenta
// mientras siga siendo cierta (FID-20); si ya no aplica, queda 'discarded'.
import knex from '#config/knex.js';
import { scoped } from '#shared/db/scoped.js';
import { findCardForWallet } from '#domains/cards/cards.repository.js';
import { formatShortDate } from '@rebono/shared';
import { walletRequest, GoogleWalletApiError } from './googleWallet.client.js';
import { GIVE_UP_HOURS, retryDelayMinutes } from './walletSyncState.js';

export const NOTIFICATION_KINDS = Object.freeze({
    REWARD_READY: 'reward_ready',
    REWARD_EXPIRING: 'reward_expiring',
});

const MESSAGES = {
    [NOTIFICATION_KINDS.REWARD_READY]: (card) => {
        if (!card.completed_at) return null;
        const until = card.reward_expires_at ? ` Tienes hasta el ${formatShortDate(card.reward_expires_at)}.` : '';
        return {
            header: '¡Completaste tu tarjeta!',
            body: `Reclama tu premio en ${card.merchant_name}: ${card.reward_description}.${until}`,
        };
    },
    [NOTIFICATION_KINDS.REWARD_EXPIRING]: (card) => {
        if (!card.reward_expires_at || new Date(card.reward_expires_at) <= new Date()) return null;
        return {
            header: 'Tu premio está por vencer',
            body: `Tu premio en ${card.merchant_name} (${card.reward_description}) vence el ${formatShortDate(card.reward_expires_at)}. ¡No lo dejes perder!`,
        };
    },
};

/**
 * Envía la notificación `kind` de la vuelta actual de la tarjeta, una sola vez.
 * Nunca lanza: el sello o el vencimiento ya quedaron guardados.
 * @returns {Promise<'sent'|'failed'|'skipped'>} skipped = no está en Wallet,
 *   no corresponde o ya se envió.
 */
async function sendCardNotification(merchantId, cardId, kind) {
    let reservationId = null;
    try {
        const card = await findCardForWallet(merchantId, cardId);
        if (!card?.google_wallet_object_id) return 'skipped';

        const message = MESSAGES[kind](card);
        if (!message) return 'skipped';

        const [reserved] = await knex('wallet_notifications')
            .insert({ merchant_id: merchantId, card_id: cardId, kind, cycle: card.cycle })
            .onConflict(['card_id', 'kind', 'cycle'])
            .ignore()
            .returning('id');
        if (!reserved) return 'skipped';
        reservationId = reserved.id;

        await postNotification(card, kind, message);

        await scoped('wallet_notifications', merchantId)
            .where({ id: reservationId })
            .update({ status: 'sent', sent_at: knex.fn.now() });
        return 'sent';
    } catch (err) {
        const detail = err instanceof GoogleWalletApiError ? `HTTP ${err.status}: ${err.message}` : err.message;
        console.error(`[GoogleWallet] Notificación ${kind} falló (${detail})`);
        if (reservationId) {
            await scoped('wallet_notifications', merchantId)
                .where({ id: reservationId })
                .update({
                    status: 'failed',
                    error: String(detail).slice(0, 255),
                    attempts: 1,
                    next_retry_at: knex.raw('now() + make_interval(mins => ?)', [retryDelayMinutes(1)]),
                })
                .catch(() => {});
        }
        return 'failed';
    }
}

function postNotification(card, kind, message) {
    return walletRequest('POST', `/loyaltyObject/${encodeURIComponent(card.google_wallet_object_id)}/addMessage`, {
        message: {
            // Único por pase aunque la base se reinicie (en desarrollo pasa).
            id: `${kind}-${card.cycle}-${Date.now()}`,
            header: message.header,
            body: message.body,
            messageType: 'TEXT_AND_NOTIFY',
            // El mensaje deja de mostrarse en el pase cuando vence el premio.
            ...(card.reward_expires_at ? { displayInterval: { end: { date: new Date(card.reward_expires_at).toISOString() } } } : {}),
        },
    });
}

/**
 * Reintenta los avisos que fallaron (FID-20), solo si siguen siendo ciertos: la
 * tarjeta sigue en la misma vuelta y el mensaje aplica (p. ej. el premio no se ha
 * canjeado). Si no, o si pasaron GIVE_UP_HOURS, se descarta.
 * @returns {Promise<{ sent: number, discarded: number, failed: number }>}
 */
export async function retryFailedNotifications(limit = 50) {
    const rows = await knex('wallet_notifications')
        .where({ status: 'failed' })
        .whereNotNull('next_retry_at')
        .where('next_retry_at', '<=', knex.fn.now())
        .orderBy('next_retry_at')
        .limit(limit)
        .select('id', 'merchant_id', 'card_id', 'kind', 'cycle', 'attempts', 'created_at');
    const summary = { sent: 0, discarded: 0, failed: 0 };

    for (const row of rows) {
        const discard = () => knex('wallet_notifications').where({ id: row.id }).update({ status: 'discarded', next_retry_at: null });
        try {
            const card = await findCardForWallet(row.merchant_id, row.card_id);
            const message = card?.google_wallet_object_id && card.cycle === row.cycle ? MESSAGES[row.kind](card) : null;
            const tooOld = Date.now() - new Date(row.created_at).getTime() >= GIVE_UP_HOURS * 3_600_000;
            if (!message || tooOld) {
                await discard();
                summary.discarded += 1;
                continue;
            }
            await postNotification(card, row.kind, message);
            await knex('wallet_notifications').where({ id: row.id }).update({ status: 'sent', sent_at: knex.fn.now(), next_retry_at: null, error: null });
            summary.sent += 1;
        } catch (err) {
            const attempts = row.attempts + 1;
            await knex('wallet_notifications')
                .where({ id: row.id })
                .update({
                    attempts,
                    error: String(err.message).slice(0, 255),
                    next_retry_at: knex.raw('now() + make_interval(mins => ?)', [retryDelayMinutes(attempts)]),
                })
                .catch(() => {});
            summary.failed += 1;
        }
    }
    return summary;
}

/** "¡Completaste tu tarjeta!": al completar la tarjeta. */
export const notifyRewardReady = (merchantId, cardId) =>
    sendCardNotification(merchantId, cardId, NOTIFICATION_KINDS.REWARD_READY);

/** "Tu premio está por vencer": unos días antes de que venza. */
export const notifyRewardExpiring = (merchantId, cardId) =>
    sendCardNotification(merchantId, cardId, NOTIFICATION_KINDS.REWARD_EXPIRING);

/**
 * Mensaje en el detalle del pase SIN notificación (FID-23: el cliente está en
 * caja cuando canjea). No cuenta para el límite de notificaciones. Nunca lanza.
 */
export async function postPassMessage(merchantId, cardId, { header, body }) {
    try {
        const card = await findCardForWallet(merchantId, cardId);
        if (!card?.google_wallet_object_id) return 'skipped';
        await walletRequest('POST', `/loyaltyObject/${encodeURIComponent(card.google_wallet_object_id)}/addMessage`, {
            message: { id: `msg-${Date.now()}`, header, body, messageType: 'TEXT' },
        });
        return 'sent';
    } catch (err) {
        const detail = err instanceof GoogleWalletApiError ? `HTTP ${err.status}: ${err.message}` : err.message;
        console.error(`[GoogleWallet] Mensaje en el pase falló (${detail})`);
        return 'failed';
    }
}
