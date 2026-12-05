// Dashboard del comercio (FID-27).
import { ANONYMIZED_CUSTOMER_NAME, RECOVERY_WINDOW_DAYS } from '@rebono/shared';
import {
    activityByDay,
    activityByUser,
    activityTotals,
    newCustomersCount,
    periodBounds,
    recoveredCustomers,
    signupsByDay,
    snapshot,
    stampsByHour,
    topCustomers,
} from './dashboard.repository.js';

export const DASHBOARD_RANGES = ['today', '7d', '30d', 'month'];

/** Fechas YYYY-MM-DD de `from` a `to`, ambas incluidas. */
function daysBetween(from, to) {
    const days = [];
    const cursor = new Date(`${from}T12:00:00Z`);
    const end = new Date(`${to}T12:00:00Z`);
    while (cursor <= end) {
        days.push(cursor.toISOString().slice(0, 10));
        cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return days;
}

const pair = (value, previous) => ({ value, previous });

/**
 * Todo el dashboard de un periodo. El empleado solo ve hoy: sus cifras y las
 * del negocio, sin ranking de clientes ni actividad del equipo.
 */
export async function getDashboard(merchantId, { range, isOwner, userId }) {
    const period = isOwner && DASHBOARD_RANGES.includes(range) ? range : 'today';
    const b = await periodBounds(period);

    const [current, previous, newNow, newBefore, snap, hours, recoveredNow, recoveredBefore] = await Promise.all([
        activityTotals(merchantId, b.from, b.to),
        activityTotals(merchantId, b.prevFrom, b.prevTo),
        newCustomersCount(merchantId, b.from, b.to),
        newCustomersCount(merchantId, b.prevFrom, b.prevTo),
        snapshot(merchantId),
        stampsByHour(merchantId, b.from, b.to),
        recoveredCustomers(merchantId, b.from, b.to, RECOVERY_WINDOW_DAYS),
        recoveredCustomers(merchantId, b.prevFrom, b.prevTo, RECOVERY_WINDOW_DAYS),
    ]);

    const result = {
        range: period,
        fromDate: b.fromDate,
        toDate: b.toDate,
        hasCustomers: snap.hasCustomers,
        kpis: {
            newCustomers: pair(newNow, newBefore),
            visits: pair(current.visits, previous.visits),
            stamps: pair(current.stamps, previous.stamps),
            redemptions: pair(current.redemptions, previous.redemptions),
            rewardsReady: { value: snap.rewardsReady },
            activeCustomers: { value: snap.activeCustomers },
            inactiveCustomers: { value: snap.inactiveCustomers },
            recoveredCustomers: pair(recoveredNow, recoveredBefore),
        },
        hours: Array.from({ length: 24 }, (_, hour) => ({ hour, stamps: hours.find((h) => h.hour === hour)?.stamps ?? 0 })),
        daily: null,
        topCustomers: null,
        employees: null,
        mine: null,
    };

    if (!isOwner) {
        result.mine = await activityTotals(merchantId, b.from, b.to, userId);
        return result;
    }

    const [byDay, signups, top, team] = await Promise.all([
        period === 'today' ? [] : activityByDay(merchantId, b.from, b.to),
        period === 'today' ? [] : signupsByDay(merchantId, b.from, b.to),
        topCustomers(merchantId, b.from, b.to),
        activityByUser(merchantId, b.from, b.to),
    ]);

    if (period !== 'today') {
        result.daily = daysBetween(b.fromDate, b.toDate).map((date) => {
            const a = byDay.find((r) => r.day === date);
            const s = signups.find((r) => r.day === date);
            return { date, stamps: a?.stamps ?? 0, visits: a?.visits ?? 0, signupsQr: s?.qr ?? 0, signupsPanel: s?.panel ?? 0 };
        });
    }
    result.topCustomers = top.map((c) => ({
        id: c.id,
        name: c.anonymized_at ? ANONYMIZED_CUSTOMER_NAME : c.name,
        inTrash: Boolean(c.deleted_at) && !c.anonymized_at,
        stamps: c.stamps,
    }));
    result.employees = team.map((u) => ({ id: u.id, name: u.name, stamps: u.stamps, redemptions: u.redemptions }));
    return result;
}
