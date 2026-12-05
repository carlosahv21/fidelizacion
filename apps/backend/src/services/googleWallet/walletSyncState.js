// Estado de sincronización con Google Wallet (FID-20): qué quedó al día y qué
// hay que reintentar. Siempre se envía el estado completo, así que reintentar
// nunca duplica nada.
import knex from '#config/knex.js';
import { NOTIFICATION_KINDS } from '@rebono/shared';
import { localDay, notify } from '#domains/notifications/notifications.service.js';

/** Espera antes del siguiente intento, según cuántos van. */
const BACKOFF_MINUTES = [1, 5, 15, 60, 180];
const LATER_MINUTES = 360;
/** Pasado esto sin lograrlo, queda "con error" y se avisa al dueño. */
export const GIVE_UP_HOURS = 72;

export const retryDelayMinutes = (attempts) => BACKOFF_MINUTES[attempts - 1] ?? LATER_MINUTES;

const message = (err) => String(err?.message ?? err ?? 'Error desconocido').slice(0, 255);

/** Marca el resultado de un envío a Google para una fila de `table` (cards o loyalty_programs). */
export async function recordSync(table, id, ok, err = null) {
    if (ok) {
        await knex(table).where({ id }).update({
            wallet_sync_status: 'ok',
            wallet_synced_at: knex.fn.now(),
            wallet_sync_error: null,
            wallet_sync_attempts: 0,
            wallet_next_retry_at: null,
            wallet_pending_since: null,
        });
        return;
    }
    const row = await knex(table).where({ id }).first('merchant_id', 'wallet_sync_status', 'wallet_sync_attempts', 'wallet_pending_since');
    if (!row) return;
    const attempts = row.wallet_sync_attempts + 1;
    const since = row.wallet_pending_since ? new Date(row.wallet_pending_since) : new Date();
    const givenUp = Date.now() - since.getTime() >= GIVE_UP_HOURS * 3_600_000;
    await knex(table)
        .where({ id })
        .update({
            wallet_sync_status: givenUp ? 'error' : 'pending',
            wallet_sync_error: message(err),
            wallet_sync_attempts: attempts,
            wallet_pending_since: since,
            wallet_next_retry_at: givenUp ? null : knex.raw('now() + make_interval(mins => ?)', [retryDelayMinutes(attempts)]),
        });
    // FID-48: avisa al dueño cuando algo pasa a "con error" (no en cada reintento).
    if (givenUp && row.wallet_sync_status !== 'error') await notifyWalletError(table, row.merchant_id);
}

function notifyWalletError(table, merchantId) {
    const isCard = table === 'cards';
    return notify({
        merchantId,
        kind: NOTIFICATION_KINDS.WALLET_ERROR,
        dedupeKey: `wallet-error:${table}:${localDay()}`,
        title: (n) =>
            isCard
                ? n === 1
                    ? '1 tarjeta no se pudo actualizar en Google Wallet'
                    : `${n} tarjetas no se pudieron actualizar en Google Wallet`
                : n === 1
                  ? '1 programa no se pudo actualizar en Google Wallet'
                  : `${n} programas no se pudieron actualizar en Google Wallet`,
        body: `Se intentó durante ${GIVE_UP_HOURS} horas. Desde Inicio puedes reintentar.`,
        link: '/panel',
        mode: 'increment',
    });
}

/** Pone a reintentar ya (botón "Reintentar"). */
export function retryNow(table, query) {
    return knex(table)
        .where(query)
        .whereIn('wallet_sync_status', ['pending', 'error'])
        .update({ wallet_sync_status: 'pending', wallet_next_retry_at: knex.fn.now(), wallet_pending_since: knex.fn.now(), wallet_sync_attempts: 0 });
}

/** Filas que toca reintentar ahora (de todos los comercios). */
export function dueForRetry(table, limit) {
    return knex(table)
        .where({ wallet_sync_status: 'pending' })
        .where('wallet_next_retry_at', '<=', knex.fn.now())
        .orderBy('wallet_next_retry_at')
        .limit(limit)
        .select('id', 'merchant_id');
}
