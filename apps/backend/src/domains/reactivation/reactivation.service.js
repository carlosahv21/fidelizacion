// Recordatorios de reactivación en Google Wallet (FID-30).
//   - Automático (proceso horario): a los N días y a los 2N días de inactividad,
//     máximo 2 por racha, solo de 9 a. m. a 7 p. m. hora de Colombia.
//   - Manual (botón del dueño): el siguiente recordatorio de la racha, sin repetir
//     a nadie en menos de 7 días.
// Sin pase guardado en Wallet no se puede enviar (llegará con WhatsApp, FID-43).
import { APP_TIMEZONE, renderReactivationMessage } from '@rebono/shared';
import { walletRequest, GoogleWalletApiError } from '#services/googleWallet/googleWallet.client.js';
import { inactiveCards, releaseMessage, reserveMessage } from './reactivation.repository.js';

const MAX_PER_EPISODE = 2;
const MIN_DAYS_BETWEEN = 7;
const SEND_FROM_HOUR = 9;
const SEND_UNTIL_HOUR = 19;

/** ¿Es hora de enviar? 9 a. m. a 7 p. m. en Colombia. */
export function inSendingHours(now = new Date()) {
    const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: APP_TIMEZONE, hour: 'numeric', hourCycle: 'h23' }).format(now));
    return hour >= SEND_FROM_HOUR && hour < SEND_UNTIL_HOUR;
}

const daysSince = (date) => (date ? (Date.now() - new Date(date).getTime()) / 86_400_000 : Infinity);

/**
 * ¿A esta tarjeta le toca un recordatorio? Devuelve la secuencia (1 o 2) o el motivo
 * para no enviar: 'no_wallet' | 'opted_out' | 'max' | 'recent' | 'not_yet' | 'disabled'.
 */
export function nextReminder(card, { source }) {
    if (!card.google_wallet_object_id) return { skip: 'no_wallet' };
    if (card.no_reminders) return { skip: 'opted_out' };
    if (source === 'auto' && !card.reactivation_enabled) return { skip: 'disabled' };
    const sequence = card.sent_in_episode + 1;
    if (sequence > MAX_PER_EPISODE) return { skip: 'max' };
    if (daysSince(card.last_sent_at) < MIN_DAYS_BETWEEN) return { skip: 'recent' };
    // Automático: el primero a los N días, el segundo a los 2N.
    if (source === 'auto' && card.days_inactive < card.inactive_days * sequence) return { skip: 'not_yet' };
    return { sequence };
}

async function send(card, sequence, { source, userId }) {
    const reservation = await reserveMessage({
        merchantId: card.merchant_id,
        cardId: card.id,
        lastActivityAt: card.last_activity_at,
        sequence,
        source,
        userId,
    });
    if (!reservation) return 'skipped';
    try {
        const body = renderReactivationMessage(
            { message: card.reactivation_message, messageEmpty: card.reactivation_message_empty },
            { name: card.customer_name, stamps: card.current_stamps, total: card.stamps_required, reward: card.reward_description, business: card.merchant_name }
        );
        await walletRequest('POST', `/loyaltyObject/${encodeURIComponent(card.google_wallet_object_id)}/addMessage`, {
            message: {
                id: `reactivation-${sequence}-${Date.now()}`,
                header: card.current_stamps > 0 ? '¡Te extrañamos!' : 'Tu tarjeta te espera',
                body,
                messageType: 'TEXT_AND_NOTIFY',
            },
        });
        return 'sent';
    } catch (err) {
        const detail = err instanceof GoogleWalletApiError ? `HTTP ${err.status}: ${err.message}` : err.message;
        console.error(`[Reactivación] El recordatorio falló (${detail})`);
        await releaseMessage(reservation).catch(() => {});
        return 'failed';
    }
}

/** Vuelta automática (todos los comercios). */
export async function runAutomaticReminders() {
    if (!inSendingHours()) return { outsideHours: true, sent: 0 };
    let sent = 0;
    let failed = 0;
    for (const card of await inactiveCards()) {
        const next = nextReminder(card, { source: 'auto' });
        if (!next.sequence) continue;
        const result = await send(card, next.sequence, { source: 'auto' });
        if (result === 'sent') sent += 1;
        if (result === 'failed') failed += 1;
    }
    return { sent, failed };
}

/** Resumen para el botón manual: a cuántos se les puede enviar y por qué no al resto. */
export async function previewManual(merchantId) {
    const summary = { inactive: 0, ready: 0, noWallet: 0, optedOut: 0, recent: 0, max: 0 };
    for (const card of await inactiveCards({ merchantId })) {
        summary.inactive += 1;
        const next = nextReminder(card, { source: 'manual' });
        if (next.sequence) summary.ready += 1;
        else if (next.skip === 'no_wallet') summary.noWallet += 1;
        else if (next.skip === 'opted_out') summary.optedOut += 1;
        else if (next.skip === 'recent') summary.recent += 1;
        else if (next.skip === 'max') summary.max += 1;
    }
    return summary;
}

const REASONS = {
    no_wallet: 'No ha guardado su tarjeta en Google Wallet',
    opted_out: 'Pidió no recibir recordatorios',
    recent: 'Ya se le envió uno hace menos de 7 días',
    max: 'Ya recibió 2 recordatorios desde que dejó de venir',
};

/** ¿Se le puede enviar ahora un recordatorio a esta tarjeta? (detalle del cliente) */
export async function reminderStatus(merchantId, cardId) {
    const [card] = await inactiveCards({ merchantId, cardId });
    if (!card) return { inactive: false, canSend: false, reason: null };
    const next = nextReminder(card, { source: 'manual' });
    return { inactive: true, canSend: Boolean(next.sequence), reason: next.sequence ? null : REASONS[next.skip] ?? null };
}

/** "Enviarle un recordatorio" a un cliente (dueño o empleado). */
export async function sendToCard(merchantId, cardId, userId) {
    const [card] = await inactiveCards({ merchantId, cardId });
    if (!card) return { result: 'not_inactive', ...(await reminderStatus(merchantId, cardId)) };
    const next = nextReminder(card, { source: 'manual' });
    if (!next.sequence) return { result: 'skipped', ...(await reminderStatus(merchantId, cardId)) };
    const result = await send(card, next.sequence, { source: 'manual', userId });
    return { result, ...(await reminderStatus(merchantId, cardId)) };
}

/** "Enviar recordatorio ahora" del dueño. */
export async function sendManual(merchantId, userId) {
    let sent = 0;
    let failed = 0;
    for (const card of await inactiveCards({ merchantId })) {
        const next = nextReminder(card, { source: 'manual' });
        if (!next.sequence) continue;
        const result = await send(card, next.sequence, { source: 'manual', userId });
        if (result === 'sent') sent += 1;
        if (result === 'failed') failed += 1;
    }
    return { sent, failed, ...(await previewManual(merchantId)) };
}
