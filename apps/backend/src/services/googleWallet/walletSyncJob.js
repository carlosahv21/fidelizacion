// Reintentos de Google Wallet (FID-20), dentro del mismo backend.
//
// Cada WALLET_SYNC_INTERVAL_MINUTES (2 por defecto) reintenta lo que quedó
// pendiente porque Google falló: tarjetas, plantillas de programa y avisos. Cada
// envío lleva el estado completo, así que reintentar nunca duplica nada.
// Con varios backends, un advisory lock deja que solo uno trabaje en cada vuelta.
// WALLET_SYNC_DISABLED=true (o REWARD_JOBS_DISABLED=true) lo apaga.
import knex from '#config/knex.js';
import { syncCardToWallet, syncProgramClass } from './googleWallet.service.js';
import { retryFailedNotifications } from './walletNotifications.js';
import { dueForRetry } from './walletSyncState.js';

const LOCK_KEY = 2002000;

export function runWalletSyncJob() {
    return knex.transaction(async (trx) => {
        const { rows } = await trx.raw('SELECT pg_try_advisory_xact_lock(?) AS locked', [LOCK_KEY]);
        if (!rows[0].locked) return { skipped: true };

        const summary = { cards: 0, cardsOk: 0, programs: 0, programsOk: 0, notifications: null };
        for (const program of await dueForRetry('loyalty_programs', 20)) {
            summary.programs += 1;
            if ((await syncProgramClass(program.merchant_id, program.id)) === 'ok') summary.programsOk += 1;
        }
        for (const card of await dueForRetry('cards', 50)) {
            summary.cards += 1;
            if ((await syncCardToWallet(card.merchant_id, card.id)) === 'ok') summary.cardsOk += 1;
        }
        summary.notifications = await retryFailedNotifications(50);
        return summary;
    });
}

export function startWalletSyncJob() {
    if (process.env.WALLET_SYNC_DISABLED === 'true' || process.env.REWARD_JOBS_DISABLED === 'true') return;
    const minutes = Number(process.env.WALLET_SYNC_INTERVAL_MINUTES) || 2;
    const run = () =>
        runWalletSyncJob()
            .then((s) => {
                if (!s.skipped && (s.cards || s.programs || s.notifications?.sent || s.notifications?.discarded || s.notifications?.failed)) {
                    console.log(
                        `[WalletSync] Tarjetas ${s.cardsOk}/${s.cards}, plantillas ${s.programsOk}/${s.programs}, avisos enviados ${s.notifications.sent}, descartados ${s.notifications.discarded}`
                    );
                }
            })
            .catch((err) => console.error(`[WalletSync] Falló la vuelta de reintentos: ${err.message}`));
    setTimeout(run, 20_000).unref();
    setInterval(run, minutes * 60_000).unref();
    console.log(`🔄 Wallet: reintentos de sincronización cada ${minutes} min`);
}
