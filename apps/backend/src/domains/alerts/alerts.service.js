// "Actividad para revisar" (FID-25), solo para el dueño.
import AppError from '#shared/utils/AppError.js';
import { ANONYMIZED_CUSTOMER_NAME, formatShortDate, formatTime } from '@rebono/shared';
import {
    activeProgramStamps,
    cardCycles,
    markReviewed,
    reviewedKeys,
    selfStamps,
    stampBurstsByUserHour,
    undoneStampsByUserDay,
} from './alerts.repository.js';

const WINDOW_DAYS = 30;
const FAST_COMPLETION_DAYS = 3; // tarjeta completada en menos de esto
const UNDO_LIMIT = 3; // más de esto en un día
const BURST_FACTOR = 2; // en una hora, más de 2 tarjetas completas de sellos
const COLLUSION_SHARE = 0.8; // quien canjea dio el 80 % o más de los sellos
const MAX_ALERTS = 50;

const DAY_MS = 24 * 60 * 60 * 1000;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const dayOf = (date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota' }).format(new Date(date));
const shortDay = (date) => formatShortDate(date).slice(0, 5);

function duration(ms) {
    const days = Math.floor(ms / DAY_MS);
    return days < 1 ? 'menos de 1 día' : plural(days, 'día', 'días');
}

const customerName = (row) => (row.customer_anonymized_at ? ANONYMIZED_CUSTOMER_NAME : row.customer_name);

export async function getAlerts(merchantId) {
    const [cycles, undos, programStamps, selfRows, reviewed] = await Promise.all([
        cardCycles(merchantId, WINDOW_DAYS),
        undoneStampsByUserDay(merchantId, WINDOW_DAYS, UNDO_LIMIT),
        activeProgramStamps(merchantId),
        selfStamps(merchantId, WINDOW_DAYS),
        reviewedKeys(merchantId),
    ]);
    const bursts = programStamps ? await stampBurstsByUserHour(merchantId, WINDOW_DAYS, programStamps * BURST_FACTOR) : [];
    const since = Date.now() - WINDOW_DAYS * DAY_MS;
    const alerts = [];

    for (const c of cycles) {
        const name = customerName(c);
        const first = new Date(c.first_stamp);
        const last = new Date(c.last_stamp);

        // Tarjeta completada muy rápido.
        if (c.stamps >= c.stamps_required && last - first < FAST_COMPLETION_DAYS * DAY_MS && last.getTime() >= since) {
            alerts.push({
                key: `fast:${c.card_id}:${c.cycle_no}`,
                kind: 'fast_completion',
                at: last,
                title: 'Tarjeta completada muy rápido',
                detail: `${name} juntó ${plural(c.stamps, 'sello', 'sellos')} en ${duration(last - first)} (${shortDay(first)} a ${shortDay(last)}).`,
                link: { cardId: c.card_id, customerName: name, from: dayOf(first), to: dayOf(last) },
            });
        }

        // Canje hecho por quien dio casi todos los sellos (solo si alguien más del equipo sellaba).
        if (
            c.redemption_id &&
            c.redeemer_role &&
            c.redeemer_role !== 'owner' &&
            new Date(c.redeemed_at).getTime() >= since &&
            c.stamps > 0 &&
            c.stamps_by_redeemer / c.stamps >= COLLUSION_SHARE &&
            c.others_active
        ) {
            const pct = Math.round((c.stamps_by_redeemer / c.stamps) * 100);
            alerts.push({
                key: `collusion:${c.redemption_id}`,
                kind: 'same_person_redeem',
                at: new Date(c.redeemed_at),
                title: 'Premio entregado por quien dio los sellos',
                detail: `${c.redeemer_name} dio el ${pct} % de los sellos de ${name} y también le entregó el premio (${shortDay(c.redeemed_at)}).`,
                link: { cardId: c.card_id, customerName: name, from: dayOf(first), to: dayOf(c.redeemed_at) },
            });
        }
    }

    for (const u of undos) {
        alerts.push({
            key: `undos:${u.user_id}:${u.day}`,
            kind: 'many_undos',
            at: new Date(u.last_at),
            title: 'Muchos sellos deshechos',
            detail: `Se deshicieron ${u.undone} sellos de ${u.user_name} el ${u.day.slice(8, 10)}/${u.day.slice(5, 7)}.`,
            link: { userId: u.user_id, type: 'stamp', from: u.day, to: u.day },
        });
    }

    for (const b of bursts) {
        const hour = new Date(b.hour_local);
        const day = `${hour.getFullYear()}-${String(hour.getMonth() + 1).padStart(2, '0')}-${String(hour.getDate()).padStart(2, '0')}`;
        const h = hour.getHours();
        const label = (x) => `${x % 12 === 0 ? 12 : x % 12}:00 ${x < 12 || x === 24 ? 'a. m.' : 'p. m.'}`;
        alerts.push({
            key: `burst:${b.user_id}:${day}T${String(h).padStart(2, '0')}`,
            kind: 'stamp_burst',
            at: new Date(b.last_at),
            title: 'Muchos sellos en una hora',
            detail: `${b.user_name} dio ${b.stamps} sellos el ${day.slice(8, 10)}/${day.slice(5, 7)} entre las ${label(h)} y las ${label(h + 1)}.`,
            link: { userId: b.user_id, type: 'stamp', from: day, to: day },
        });
    }

    for (const t of selfRows) {
        alerts.push({
            key: `self:${t.id}`,
            kind: 'self_stamp',
            at: new Date(t.created_at),
            title: 'Movimiento en la propia tarjeta',
            detail:
                t.type === 'redemption'
                    ? `${t.user_name} canjeó el premio de su propia tarjeta el ${shortDay(t.created_at)} a las ${formatTime(t.created_at)}.`
                    : `${t.user_name} se dio ${plural(t.quantity, 'sello', 'sellos')} en su propia tarjeta el ${shortDay(t.created_at)} a las ${formatTime(t.created_at)}.`,
            link: { cardId: t.card_id, customerName: t.customer_name, from: dayOf(t.created_at), to: dayOf(t.created_at) },
        });
    }

    return alerts
        .filter((a) => !reviewed.has(a.key))
        // "p. m." al final ya trae su punto.
        .map((a) => ({ ...a, detail: a.detail.replace(/\.\.$/, '.') }))
        .sort((a, b) => b.at - a.at)
        .slice(0, MAX_ALERTS);
}

const KEY_PATTERN = /^(fast|collusion|undos|burst|self):[0-9a-zA-Z:\-T]{1,180}$/;

export async function reviewAlert(merchantId, key, userId) {
    if (typeof key !== 'string' || !KEY_PATTERN.test(key)) throw new AppError('Alerta no válida', 400, 'INVALID_ALERT');
    await markReviewed(merchantId, key, userId);
}
