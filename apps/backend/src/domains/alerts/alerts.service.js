// "Actividad para revisar" (FID-25), solo para el dueño.
import AppError from '#shared/utils/AppError.js';
import { removeStamps } from '#domains/cards/cards.repository.js';
import { syncCardToWallet } from '#services/googleWallet/googleWallet.service.js';
import {
    activeProgramStamps,
    cardCycles,
    cardsWithCustomers,
    insertReview,
    listReviews,
    merchantHours,
    recentCustomers,
    reviewedKeys,
    teamMembers,
    undoneStamps,
    validTransactions,
} from './alerts.repository.js';
import { RULES, evaluate } from './alerts.rules.js';
import { markReadByKey } from '#domains/notifications/notifications.repository.js';

const MAX_ALERTS = 100;

/** Todas las alertas de los últimos 30 días, revisadas o no. */
async function computeAlerts(merchantId) {
    const days = RULES.WINDOW_DAYS;
    // 9 compara con las 4 semanas anteriores: se cargan 30 + 28 días de sellos.
    const [txs, undos, cards, customers, users, hours, cycles, programStamps] = await Promise.all([
        validTransactions(merchantId, days + 28),
        undoneStamps(merchantId, days),
        cardsWithCustomers(merchantId),
        recentCustomers(merchantId, days),
        teamMembers(merchantId),
        merchantHours(merchantId),
        cardCycles(merchantId, days),
        activeProgramStamps(merchantId),
    ]);
    return evaluate({ txs, undos, cards, customers, users, hours, cycles, programStamps });
}

/** Pendientes: las que el dueño aún no revisa. */
export async function getAlerts(merchantId) {
    const [alerts, reviewed] = await Promise.all([computeAlerts(merchantId), reviewedKeys(merchantId)]);
    return alerts.filter((a) => !reviewed.has(a.key)).slice(0, MAX_ALERTS);
}

const OUTCOMES = ['ok', 'problem'];
const MAX_REMOVE = 50;

/**
 * Revisa una alerta: "Está bien" o "Hay un problema", con nota opcional. Con
 * problema y una tarjeta de por medio, puede quitar sellos (queda como ajuste).
 */
export async function reviewAlert(merchantId, { key, outcome, note, removeStamps: toRemove }, userId) {
    if (typeof key !== 'string' || key.length > 200) throw new AppError('Alerta no válida', 400, 'INVALID_ALERT');
    if (!OUTCOMES.includes(outcome)) throw new AppError('Elige si está bien o si hay un problema', 400, 'INVALID_OUTCOME');
    const cleanNote = typeof note === 'string' && note.trim() ? note.trim().slice(0, 300) : null;
    const quantity = toRemove === undefined || toRemove === null || toRemove === 0 ? 0 : Number(toRemove);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_REMOVE) {
        throw new AppError(`Puedes quitar entre 1 y ${MAX_REMOVE} sellos`, 400, 'INVALID_QUANTITY');
    }

    // La alerta se busca en el servidor: así la copia del historial y la tarjeta son las reales.
    const [alerts, reviewed] = await Promise.all([computeAlerts(merchantId), reviewedKeys(merchantId)]);
    if (reviewed.has(key)) throw new AppError('Esta alerta ya se revisó', 409, 'ALREADY_REVIEWED');
    const alert = alerts.find((a) => a.key === key);
    if (!alert) throw new AppError('Esta alerta ya no está activa. Recarga la página.', 404, 'ALERT_NOT_FOUND');

    let removed = null;
    if (quantity > 0) {
        if (outcome !== 'problem') throw new AppError('Solo se quitan sellos si hay un problema', 400, 'INVALID_OUTCOME');
        if (!alert.link.cardId) throw new AppError('Esta alerta no es de una tarjeta', 400, 'NO_CARD');
        removed = await removeStamps(merchantId, alert.link.cardId, quantity, userId, cleanNote);
        await syncCardToWallet(merchantId, alert.link.cardId);
    }

    await insertReview(merchantId, { alert, outcome, note: cleanNote, stampsRemoved: quantity }, userId);
    // FID-48: la notificación de esta alerta queda leída para quien la revisó.
    await markReadByKey(merchantId, `alert:${key}`, userId).catch(() => {});
    return { key, outcome, removed };
}

/** Historial de alertas revisadas. */
export async function getReviews(merchantId) {
    const rows = await listReviews(merchantId);
    return rows.map((r) => ({
        id: r.id,
        kind: r.alert_kind,
        title: r.alert_title,
        detail: r.alert_detail,
        at: r.alert_at,
        outcome: r.outcome,
        note: r.note,
        stampsRemoved: r.stamps_removed,
        reviewedAt: r.reviewed_at,
        reviewedBy: r.reviewer_name,
    }));
}
