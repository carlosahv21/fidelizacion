// Proceso programado de premios (FID-15), dentro del mismo backend.
//
// Cada hora (REWARD_JOBS_INTERVAL_MINUTES) y unos segundos después de arrancar:
//   1. Vence los premios no reclamados a tiempo: la tarjeta vuelve a 0, queda el
//      movimiento 'expiration' y se actualiza el pase en Google Wallet.
//   2. Envía el recordatorio "Tu premio está por vencer" a quien le quedan
//      REWARD_REMINDER_DAYS días o menos.
//   3. FID-28: borra definitivamente (anonimiza) los clientes que llevan
//      TRASH_RETENTION_DAYS días en la papelera.
//   4. FID-30: recordatorios de reactivación a clientes inactivos (solo de
//      9 a. m. a 7 p. m. hora de Colombia).
//   5. FID-48: notificaciones de premios por vencer, resumen semanal de
//      "Sin venir" y limpieza de notificaciones viejas.
//
// Si hay varios backends corriendo, un advisory lock de PostgreSQL deja que solo
// uno trabaje en cada vuelta. REWARD_JOBS_DISABLED=true lo apaga.
import knex from '#config/knex.js';
import { REWARD_REMINDER_DAYS, TRASH_RETENTION_DAYS } from '@rebono/shared';
import { listTrashToPurgeAllMerchants } from '#domains/customers/customers.repository.js';
import { anonymizeAndClearWallet } from '#domains/customers/customers.service.js';
import {
    expireReward,
    listExpiredRewardsAllMerchants,
    listRewardsToRemindAllMerchants,
} from '#domains/cards/cards.repository.js';
import { syncCardToWallet } from '#services/googleWallet/googleWallet.service.js';
import { notifyRewardExpiring } from '#services/googleWallet/walletNotifications.js';
import { runAutomaticReminders } from '#domains/reactivation/reactivation.service.js';
import { runDailyNotices } from '#services/notifications/notificationJobs.js';

// Número fijo que identifica este proceso en pg_try_advisory_xact_lock.
const LOCK_KEY = 1501500;

/** Una vuelta del proceso. Devuelve qué hizo; { skipped: true } si otro la está corriendo. */
export function runRewardJobs() {
    // El lock es de la transacción: se libera solo al terminar, aunque algo falle.
    return knex.transaction(async (trx) => {
        const { rows } = await trx.raw('SELECT pg_try_advisory_xact_lock(?) AS locked', [LOCK_KEY]);
        if (!rows[0].locked) return { skipped: true };

        let expired = 0;
        for (const card of await listExpiredRewardsAllMerchants()) {
            if (await expireReward(card.merchant_id, card.id)) {
                expired += 1;
                await syncCardToWallet(card.merchant_id, card.id);
            }
        }

        let reminded = 0;
        for (const card of await listRewardsToRemindAllMerchants(REWARD_REMINDER_DAYS)) {
            if ((await notifyRewardExpiring(card.merchant_id, card.id)) === 'sent') reminded += 1;
        }

        let purged = 0;
        for (const customer of await listTrashToPurgeAllMerchants(TRASH_RETENTION_DAYS)) {
            if ((await anonymizeAndClearWallet(customer.merchant_id, customer.id)).purged) purged += 1;
        }

        const reactivation = await runAutomaticReminders();

        let notifications = null;
        try {
            notifications = await runDailyNotices();
        } catch (err) {
            console.error(`[Notificaciones] Resúmenes diarios: ${err.message}`);
        }

        return { expired, reminded, purged, reactivation, notifications };
    });
}

async function tick() {
    try {
        const result = await runRewardJobs();
        if (result.expired || result.reminded) {
            console.log(`[Premios] ${result.expired} premio(s) vencido(s), ${result.reminded} recordatorio(s) enviado(s)`);
        }
        if (result.purged) console.log(`[Papelera] ${result.purged} cliente(s) borrado(s) definitivamente`);
        if (result.reactivation?.sent) console.log(`[Reactivación] ${result.reactivation.sent} recordatorio(s) enviado(s)`);
        if (result.notifications?.notices) console.log(`[Notificaciones] ${result.notifications.notices} resumen(es) creado(s)`);
    } catch (err) {
        console.error(`[Premios] El proceso programado falló: ${err.message}`);
    }
}

export function startRewardJobs() {
    if (process.env.REWARD_JOBS_DISABLED === 'true') return;
    const minutes = Number(process.env.REWARD_JOBS_INTERVAL_MINUTES) || 60;
    setTimeout(tick, 5_000);
    setInterval(tick, minutes * 60_000);
    console.log(`⏰ Premios: revisión de vencimientos cada ${minutes} min`);
}
