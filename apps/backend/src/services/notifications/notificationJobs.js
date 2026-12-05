// Procesos programados de las notificaciones del panel (FID-48).
//
// Cada 10 min (NOTIFICATION_JOBS_INTERVAL_MINUTES): evalúa la "Actividad para
// revisar" de cada comercio y crea una notificación por cada alerta nueva sin
// revisar. La clave de la alerta es estable, así que nunca se repite.
//
// runDailyNotices() la llama el proceso de premios (cada hora):
//   - "N premios vencen en los próximos 7 días" (una vez al día).
//   - Los lunes: "N clientes dejaron de venir esta semana".
//   - Borra las notificaciones de más de NOTIFICATION_RETENTION_DAYS días.
//
// NOTIFICATION_JOBS_DISABLED=true apaga el de alertas.
import knex from '#config/knex.js';
import {
    APP_TIMEZONE,
    EXPIRING_REWARDS_NOTICE_DAYS,
    NOTIFICATION_KINDS,
    NOTIFICATION_RETENTION_DAYS,
} from '@rebono/shared';
import { getAlerts } from '#domains/alerts/alerts.service.js';
import { localDay, notify } from '#domains/notifications/notifications.service.js';
import {
    activeMerchantIds,
    expiringRewardsByMerchant,
    newlyInactiveByMerchant,
    purgeOlderThan,
} from '#domains/notifications/notifications.repository.js';

const LOCK_KEY = 4804800;
/** Solo se avisan las alertas de las últimas 24 h: al estrenar el módulo no llegan las de todo el mes. */
const ALERT_LOOKBACK_MS = 24 * 3_600_000;

/** Una vuelta del proceso de alertas. { skipped: true } si otro backend la está corriendo. */
export function runAlertNotifications() {
    return knex.transaction(async (trx) => {
        const { rows } = await trx.raw('SELECT pg_try_advisory_xact_lock(?) AS locked', [LOCK_KEY]);
        if (!rows[0].locked) return { skipped: true };

        let created = 0;
        const since = Date.now() - ALERT_LOOKBACK_MS;
        for (const merchantId of await activeMerchantIds()) {
            try {
                for (const alert of await getAlerts(merchantId)) {
                    if (new Date(alert.at).getTime() < since) continue;
                    const result = await notify({
                        merchantId,
                        kind: NOTIFICATION_KINDS.ALERT,
                        dedupeKey: `alert:${alert.key}`,
                        title: `Para revisar: ${alert.title}`,
                        body: alert.detail,
                        link: '/panel/actividad',
                    });
                    if (result?.created) created += 1;
                }
            } catch (err) {
                console.error(`[Notificaciones] Alertas del comercio ${merchantId}: ${err.message}`);
            }
        }
        return { created };
    });
}

const _weekday = new Intl.DateTimeFormat('en-US', { timeZone: APP_TIMEZONE, weekday: 'short' });
const isMonday = (date = new Date()) => _weekday.format(date) === 'Mon';

const plural = (n, one, many) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/** Resúmenes diarios/semanales y limpieza. Lo llama rewardJobs dentro de su lock. */
export async function runDailyNotices() {
    const today = localDay();
    let notices = 0;

    for (const { merchant_id: merchantId, total } of await expiringRewardsByMerchant(EXPIRING_REWARDS_NOTICE_DAYS)) {
        const result = await notify({
            merchantId,
            kind: NOTIFICATION_KINDS.EXPIRING_REWARDS,
            dedupeKey: `expiring-rewards:${today}`,
            title: `${plural(total, 'premio vence', 'premios vencen')} en los próximos ${EXPIRING_REWARDS_NOTICE_DAYS} días`,
            body: 'Si no lo reclaman a tiempo, la tarjeta vuelve a empezar. Puedes recordárselo cuando vengan.',
            link: '/panel/clientes?filtro=ready',
            mode: 'once',
        });
        if (result?.created) notices += 1;
    }

    if (isMonday()) {
        for (const { merchant_id: merchantId, total } of await newlyInactiveByMerchant()) {
            const result = await notify({
                merchantId,
                kind: NOTIFICATION_KINDS.INACTIVE_WEEKLY,
                dedupeKey: `inactive-weekly:${today}`,
                title: `${plural(total, 'cliente dejó', 'clientes dejaron')} de venir esta semana`,
                body: 'Pasaron a "Sin venir". Desde Clientes puedes enviarles un recordatorio.',
                link: '/panel/clientes?filtro=inactive',
                mode: 'once',
            });
            if (result?.created) notices += 1;
        }
    }

    const purged = await purgeOlderThan(NOTIFICATION_RETENTION_DAYS);
    return { notices, purged };
}

async function tick() {
    try {
        const result = await runAlertNotifications();
        if (result.created) console.log(`[Notificaciones] ${result.created} alerta(s) nueva(s) para revisar`);
    } catch (err) {
        console.error(`[Notificaciones] El proceso de alertas falló: ${err.message}`);
    }
}

export function startNotificationJobs() {
    if (process.env.NOTIFICATION_JOBS_DISABLED === 'true') return;
    const minutes = Number(process.env.NOTIFICATION_JOBS_INTERVAL_MINUTES) || 10;
    setTimeout(tick, 15_000);
    setInterval(tick, minutes * 60_000);
    console.log(`🔔 Notificaciones: revisión de actividad cada ${minutes} min`);
}
