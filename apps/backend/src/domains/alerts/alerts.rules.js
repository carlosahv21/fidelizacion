// Reglas de "Actividad para revisar" (FID-25). Funciones puras: reciben los datos
// del comercio y devuelven alertas. Mejor mostrar algo que pueda ser sospechoso
// que no mostrar nada: el dueño decide al revisar.
import { ANONYMIZED_CUSTOMER_NAME, DEFAULT_CLOSING_TIME, DEFAULT_OPENING_TIME, formatColombianMobile, formatTime } from '@rebono/shared';

export const RULES = {
    WINDOW_DAYS: 30,
    CARD_HOUR_STAMPS: 3, // 1. una tarjeta: 3+ sellos en menos de una hora
    MOMENT_GAP_MIN: 30, // 2. "momentos distintos": separados 30+ minutos
    FAST_COMPLETION_DAYS: 3, // 3. tarjeta completada en menos de 3 días
    REDEEM_GAP_DAYS: 7, // 6. dos premios en menos de 7 días
    NEW_CUSTOMER_STAMPS: 3, // 7. cliente nuevo con 3+ sellos el primer día
    AVERAGE_FACTOR: 2, // 9. el doble del promedio diario…
    AVERAGE_MIN_STAMPS: 10, //    …con al menos 10 sellos ese día…
    AVERAGE_MIN_DAYS: 5, //       …y 5 días de historia
    SAME_CUSTOMER_TIMES: 4, // 11. mismo cliente 4+ veces en 7 días
    UNDO_LIMIT: 3, // 12. más de 3 sellos deshechos en un día
    COLLUSION_SHARE: 0.8, // 13. quien canjea dio el 80 % o más de los sellos
    SIGNUPS_PER_HOUR: 5, // 14. 5+ clientes registrados desde el panel en una hora
    NO_QR_MIN: 5, // 15. 5+ sellos sin QR en el día…
    NO_QR_SHARE: 0.5, //    …y más de la mitad de sus sellos
    PHONE_GAP: 5, // 16. celulares que difieren en 5 o menos
    QR_SIGNUPS_PER_HOUR: 10, // 17. 10+ registros por QR en una hora
    MIGRATIONS_PER_DAY: 10, // FID-26: más de 10 tarjetas de cartón pasadas por la misma persona en un día
};

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const BOGOTA_OFFSET = 5 * HOUR_MS; // Colombia no tiene horario de verano

const ms = (d) => new Date(d).getTime();
const local = (d) => new Date(ms(d) - BOGOTA_OFFSET);
const dayKey = (d) => local(d).toISOString().slice(0, 10);
const minuteOfDay = (d) => local(d).getUTCHours() * 60 + local(d).getUTCMinutes();
const ddmm = (day) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const stamps = (n) => plural(n, 'sello', 'sellos');
/** "a las 3:05 p. m." o "entre las 3:05 p. m. y las 3:40 p. m." */
const between = (from, to) => (formatTime(from) === formatTime(to) ? `a las ${formatTime(from)}` : `entre las ${formatTime(from)} y las ${formatTime(to)}`);
const toMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Grupos de un arreglo por clave. */
function groupBy(items, keyOf) {
    const map = new Map();
    for (const item of items) {
        const key = keyOf(item);
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(item);
    }
    return map;
}

/**
 * Ventanas deslizantes: para cada elemento, la suma de `valueOf` de los anteriores
 * dentro de `spanMs`. Llama a `onHit(windowItems, total)` cuando total >= limit.
 */
function slidingWindows(items, spanMs, limit, valueOf, onHit) {
    let start = 0;
    let total = 0;
    for (let end = 0; end < items.length; end += 1) {
        total += valueOf(items[end]);
        while (ms(items[end].created_at) - ms(items[start].created_at) >= spanMs) {
            total -= valueOf(items[start]);
            start += 1;
        }
        if (total >= limit) onHit(items.slice(start, end + 1), total);
    }
}

/** Agrega o mejora una alerta con la misma clave (se queda la de más volumen). */
function upsert(map, alert, weight) {
    const prev = map.get(alert.key);
    if (!prev || weight > prev.weight) map.set(alert.key, { ...alert, weight });
}

export function evaluate({ txs, undos, cards, customers, users, hours, cycles, programStamps }) {
    const since = Date.now() - RULES.WINDOW_DAYS * DAY_MS;
    const recent = (d) => ms(d) >= since;
    const cardById = new Map(cards.map((c) => [c.id, c]));
    const cardByCustomer = new Map(cards.map((c) => [c.customer_id, c]));
    const userById = new Map(users.map((u) => [u.id, u]));
    const customerName = (card) => (!card ? 'Un cliente' : card.customer_anonymized_at ? ANONYMIZED_CUSTOMER_NAME : card.customer_name);
    const userName = (id) => userById.get(id)?.name ?? 'Alguien del equipo';
    const person = (id) => (id ? { id, name: userName(id) } : undefined);
    const cardLink = (cardId, from, to) => ({ cardId, customerName: customerName(cardById.get(cardId)), from: dayKey(from), to: dayKey(to) });
    const userLink = (userId, day) => ({ userId, type: 'stamp', from: day, to: day });

    const stampTxs = txs.filter((t) => t.type === 'stamp');
    const redemptions = txs.filter((t) => t.type === 'redemption');
    const out = new Map();

    // ── Por tarjeta ───────────────────────────────────────────────────
    for (const [cardId, list] of groupBy(stampTxs, (t) => t.card_id)) {
        const card = cardById.get(cardId);
        const name = customerName(card);

        // 1. Varios sellos en menos de una hora.
        slidingWindows(list, HOUR_MS, RULES.CARD_HOUR_STAMPS, (t) => t.quantity, (win, total) => {
            const last = win[win.length - 1];
            if (!recent(last.created_at)) return;
            const day = dayKey(last.created_at);
            const when = win.length === 1 ? `de una vez a las ${formatTime(last.created_at)}` : between(win[0].created_at, last.created_at);
            upsert(
                out,
                {
                    key: `cardhour:${cardId}:${day}`,
                    kind: 'card_hour_burst',
                    at: new Date(last.created_at),
                    title: 'Varios sellos en menos de una hora',
                    detail: `${name} recibió ${stamps(total)} el ${ddmm(day)} ${when}.`,
                    link: cardLink(cardId, last.created_at, last.created_at),
                    person: person(last.user_id),
                },
                total
            );
        });

        // 2. Sellos en varios momentos del mismo día · 5. máximo diario días seguidos.
        const byDay = groupBy(list, (t) => dayKey(t.created_at));
        const maxDays = [];
        for (const [day, dayList] of byDay) {
            const moments = [];
            for (const t of dayList) {
                const prev = moments[moments.length - 1];
                if (!prev || ms(t.created_at) - ms(prev.last) >= RULES.MOMENT_GAP_MIN * 60_000) moments.push({ first: t.created_at, last: t.created_at });
                else prev.last = t.created_at;
            }
            const last = dayList[dayList.length - 1];
            if (moments.length >= 2 && recent(last.created_at)) {
                out.set(`moments:${cardId}:${day}`, {
                    key: `moments:${cardId}:${day}`,
                    kind: 'card_many_moments',
                    at: new Date(last.created_at),
                    title: 'Sellos en varios momentos del mismo día',
                    detail: `${name} recibió sellos ${plural(moments.length, 'vez', 'veces')} el ${ddmm(day)}: ${moments.map((m) => formatTime(m.first)).join(', ')}.`,
                    link: cardLink(cardId, last.created_at, last.created_at),
                    person: person(last.user_id),
                });
            }
            const dayTotal = dayList.reduce((sum, t) => sum + t.quantity, 0);
            if (card?.stamp_mode === 'purchase' && card.max_stamps_per_day && dayTotal >= card.max_stamps_per_day) maxDays.push(day);
        }
        maxDays.sort();
        for (let i = 1, run = 1; i <= maxDays.length; i += 1) {
            const consecutive = i < maxDays.length && ms(`${maxDays[i]}T12:00:00Z`) - ms(`${maxDays[i - 1]}T12:00:00Z`) === DAY_MS;
            if (consecutive) {
                run += 1;
                continue;
            }
            const lastDay = maxDays[i - 1];
            if (run >= 2 && ms(`${lastDay}T23:59:59Z`) >= since) {
                const firstDay = maxDays[i - run];
                out.set(`maxstreak:${cardId}:${lastDay}`, {
                    key: `maxstreak:${cardId}:${lastDay}`,
                    kind: 'daily_max_streak',
                    at: new Date(`${lastDay}T17:00:00Z`),
                    title: 'Máximo de sellos varios días seguidos',
                    detail: `${name} recibió el máximo diario (${stamps(card.max_stamps_per_day)}) ${run} días seguidos, del ${ddmm(firstDay)} al ${ddmm(lastDay)}.`,
                    link: { cardId, customerName: name, from: firstDay, to: lastDay },
                });
            }
            run = 1;
        }
    }

    // 6. Dos premios en menos de 7 días.
    for (const [cardId, list] of groupBy(redemptions, (t) => t.card_id)) {
        for (let i = 1; i < list.length; i += 1) {
            const gap = ms(list[i].created_at) - ms(list[i - 1].created_at);
            if (gap < RULES.REDEEM_GAP_DAYS * DAY_MS && recent(list[i].created_at)) {
                out.set(`redeems:${list[i].id}`, {
                    key: `redeems:${list[i].id}`,
                    kind: 'frequent_redeems',
                    at: new Date(list[i].created_at),
                    title: 'Dos premios en menos de una semana',
                    detail: `${customerName(cardById.get(cardId))} canjeó un premio el ${ddmm(dayKey(list[i - 1].created_at))} y otro el ${ddmm(dayKey(list[i].created_at))}.`,
                    link: cardLink(cardId, list[i - 1].created_at, list[i].created_at),
                    person: person(list[i].user_id),
                });
            }
        }
    }

    // 7. Cliente nuevo con varios sellos el primer día.
    for (const customer of customers) {
        const card = cardByCustomer.get(customer.id);
        if (!card) continue;
        const firstDay = dayKey(customer.created_at);
        const given = stampTxs.filter((t) => t.card_id === card.id && dayKey(t.created_at) === firstDay);
        const total = given.reduce((sum, t) => sum + t.quantity, 0);
        if (total >= RULES.NEW_CUSTOMER_STAMPS) {
            out.set(`newcust:${customer.id}`, {
                key: `newcust:${customer.id}`,
                kind: 'new_customer_stamps',
                at: new Date(given[given.length - 1].created_at),
                title: 'Cliente nuevo con varios sellos el primer día',
                detail: `${customer.name} se registró el ${ddmm(firstDay)} y ese mismo día recibió ${stamps(total)}.`,
                link: cardLink(card.id, customer.created_at, customer.created_at),
                person: person(given[given.length - 1].user_id),
            });
        }
    }

    // 3, 4 y 13: por vuelta de tarjeta (de un canje al siguiente).
    for (const c of cycles) {
        const name = c.customer_anonymized_at ? ANONYMIZED_CUSTOMER_NAME : c.customer_name;
        const first = new Date(c.first_stamp);
        const last = new Date(c.last_stamp);
        if (c.stamps >= c.stamps_required && last - first < RULES.FAST_COMPLETION_DAYS * DAY_MS && recent(last)) {
            const days = Math.floor((last - first) / DAY_MS);
            out.set(`fast:${c.card_id}:${c.cycle_no}`, {
                key: `fast:${c.card_id}:${c.cycle_no}`,
                kind: 'fast_completion',
                at: last,
                title: 'Tarjeta completada muy rápido',
                detail: `${name} juntó ${stamps(c.stamps)} en ${days < 1 ? 'menos de 1 día' : plural(days, 'día', 'días')} (${ddmm(dayKey(first))} a ${ddmm(dayKey(last))}).`,
                link: { cardId: c.card_id, customerName: name, from: dayKey(first), to: dayKey(last) },
            });
        }
        if (!c.redemption_id || !recent(c.redeemed_at)) continue;
        if (dayKey(c.last_stamp) === dayKey(c.redeemed_at)) {
            out.set(`samedayredeem:${c.redemption_id}`, {
                key: `samedayredeem:${c.redemption_id}`,
                kind: 'same_day_redeem',
                at: new Date(c.redeemed_at),
                title: 'Completó y canjeó el mismo día',
                detail: `${name} completó su tarjeta y canjeó el premio el mismo día (${ddmm(dayKey(c.redeemed_at))}).`,
                link: { cardId: c.card_id, customerName: name, from: dayKey(c.redeemed_at), to: dayKey(c.redeemed_at) },
                person: person(c.redeemed_by),
            });
        }
        // Cuentan también los sellos que esa persona pasó del cartón (FID-26).
        if (c.stamps_total > 0 && c.stamps_by_redeemer / c.stamps_total >= RULES.COLLUSION_SHARE) {
            const pct = Math.round((c.stamps_by_redeemer / c.stamps_total) * 100);
            out.set(`collusion:${c.redemption_id}`, {
                key: `collusion:${c.redemption_id}`,
                kind: 'same_person_redeem',
                at: new Date(c.redeemed_at),
                title: 'Premio entregado por quien dio los sellos',
                detail: `${userName(c.redeemed_by)} dio el ${pct} % de los sellos de ${name} y también le entregó el premio (${ddmm(dayKey(c.redeemed_at))}).`,
                link: { cardId: c.card_id, customerName: name, from: dayKey(first), to: dayKey(c.redeemed_at) },
                person: person(c.redeemed_by),
            });
        }
    }

    // ── Por persona del equipo (dueño incluido) ───────────────────────
    const opening = toMinutes(hours?.opening_time?.slice(0, 5) ?? DEFAULT_OPENING_TIME);
    const closing = toMinutes(hours?.closing_time?.slice(0, 5) ?? DEFAULT_CLOSING_TIME);
    const isOpen = (m) => (opening < closing ? m >= opening && m < closing : m >= opening || m < closing);
    const burstLimit = programStamps ?? 10;

    for (const [userId, list] of groupBy(stampTxs.filter((t) => t.user_id), (t) => t.user_id)) {
        const name = userName(userId);

        // 8. Muchos sellos en una hora (a cualquier cliente).
        slidingWindows(list, HOUR_MS, burstLimit, (t) => t.quantity, (win, total) => {
            const last = win[win.length - 1];
            if (!recent(last.created_at)) return;
            const day = dayKey(last.created_at);
            upsert(
                out,
                {
                    key: `burst:${userId}:${day}`,
                    kind: 'stamp_burst',
                    at: new Date(last.created_at),
                    title: 'Muchos sellos en una hora',
                    detail: `${name} dio ${stamps(total)} en menos de una hora el ${ddmm(day)}, ${between(win[0].created_at, last.created_at)}.`,
                    link: userLink(userId, day),
                    person: person(userId),
                },
                total
            );
        });

        const byDay = groupBy(list, (t) => dayKey(t.created_at));
        const totals = [...byDay].map(([day, dayList]) => ({ day, total: dayList.reduce((s, t) => s + t.quantity, 0), list: dayList })).sort((a, b) => a.day.localeCompare(b.day));

        for (const { day, total, list: dayList } of totals) {
            const lastTx = dayList[dayList.length - 1];
            if (!recent(lastTx.created_at)) continue;

            // 9. El doble de su promedio diario (días que trabajó en las 4 semanas anteriores).
            const history = totals.filter((d) => d.day < day && ms(`${day}T12:00:00Z`) - ms(`${d.day}T12:00:00Z`) <= 28 * DAY_MS);
            if (history.length >= RULES.AVERAGE_MIN_DAYS && total >= RULES.AVERAGE_MIN_STAMPS) {
                const average = history.reduce((s, d) => s + d.total, 0) / history.length;
                if (total >= RULES.AVERAGE_FACTOR * average) {
                    out.set(`avg:${userId}:${day}`, {
                        key: `avg:${userId}:${day}`,
                        kind: 'above_average',
                        at: new Date(lastTx.created_at),
                        title: 'Muchos más sellos que de costumbre',
                        detail: `${name} dio ${stamps(total)} el ${ddmm(day)}; normalmente da unos ${Math.round(average)} por día.`,
                        link: userLink(userId, day),
                        person: person(userId),
                    });
                }
            }

            // 10. Sellos fuera del horario.
            const outside = dayList.filter((t) => !isOpen(minuteOfDay(t.created_at)));
            if (outside.length > 0) {
                out.set(`offhours:${userId}:${day}`, {
                    key: `offhours:${userId}:${day}`,
                    kind: 'off_hours',
                    at: new Date(outside[outside.length - 1].created_at),
                    title: 'Sellos fuera del horario',
                    detail: `${name} dio ${stamps(outside.reduce((s, t) => s + t.quantity, 0))} fuera del horario el ${ddmm(day)} (${outside
                        .slice(0, 4)
                        .map((t) => formatTime(t.created_at))
                        .join(', ')}${outside.length > 4 ? '…' : ''}).`,
                    link: userLink(userId, day),
                    person: person(userId),
                });
            }

            // 15. Sellos sin escanear el QR (buscando por nombre o desde Clientes).
            const noQr = dayList.filter((t) => t.origin === 'escaner_busqueda' || t.origin === 'clientes');
            if (noQr.length >= RULES.NO_QR_MIN && noQr.length / dayList.length > RULES.NO_QR_SHARE) {
                out.set(`noqr:${userId}:${day}`, {
                    key: `noqr:${userId}:${day}`,
                    kind: 'no_qr_stamps',
                    at: new Date(noQr[noQr.length - 1].created_at),
                    title: 'Sellos sin escanear el QR',
                    detail: `${name} dio ${noQr.length} de sus ${dayList.length} sellos del ${ddmm(day)} buscando al cliente, sin escanear su tarjeta.`,
                    link: userLink(userId, day),
                    person: person(userId),
                });
            }
        }

        // 11. El mismo cliente muchas veces en una semana. Una alerta por episodio:
        // las ventanas que se solapan con la anterior la actualizan en vez de repetirla.
        for (const [cardId, cardList] of groupBy(list, (t) => t.card_id)) {
            let episode = null; // { key, end }
            slidingWindows(cardList, 7 * DAY_MS, RULES.SAME_CUSTOMER_TIMES, () => 1, (win) => {
                const last = win[win.length - 1];
                if (!recent(last.created_at)) return;
                if (!episode || ms(win[0].created_at) > ms(episode.end)) {
                    episode = { key: `often:${userId}:${cardId}:${dayKey(win[0].created_at)}`, start: win[0].created_at };
                }
                episode.end = last.created_at;
                const count = cardList.filter((t) => ms(t.created_at) >= ms(episode.start) && ms(t.created_at) <= ms(episode.end)).length;
                out.set(episode.key, {
                    key: episode.key,
                    kind: 'same_customer_often',
                    at: new Date(last.created_at),
                    title: 'El mismo cliente muchas veces',
                    detail: `${name} le dio sellos a ${customerName(cardById.get(cardId))} ${count} veces entre el ${ddmm(dayKey(episode.start))} y el ${ddmm(dayKey(last.created_at))}.`,
                    link: { ...cardLink(cardId, episode.start, last.created_at), userId },
                    person: person(userId),
                });
            });
        }
    }

    // 12. Muchos sellos deshechos en un día.
    for (const [key, list] of groupBy(undos.filter((u) => recent(u.created_at)), (u) => `${u.user_id}:${dayKey(u.created_at)}`)) {
        if (list.length <= RULES.UNDO_LIMIT) continue;
        const [userId, day] = [list[0].user_id, dayKey(list[0].created_at)];
        out.set(`undos:${key}`, {
            key: `undos:${key}`,
            kind: 'many_undos',
            at: new Date(list.reduce((a, u) => (ms(u.undone_at) > ms(a) ? u.undone_at : a), list[0].undone_at)),
            title: 'Muchos sellos deshechos',
            detail: `Se deshicieron ${list.length} sellos de ${userName(userId)} el ${ddmm(day)}.`,
            link: userLink(userId, day),
            person: person(userId),
        });
    }

    // 19. Movimientos en la propia tarjeta.
    for (const t of txs.filter((x) => x.flag === 'self_stamp' && recent(x.created_at))) {
        out.set(`self:${t.id}`, {
            key: `self:${t.id}`,
            kind: 'self_stamp',
            at: new Date(t.created_at),
            title: 'Movimiento en la propia tarjeta',
            detail:
                t.type === 'redemption'
                    ? `${userName(t.user_id)} canjeó el premio de su propia tarjeta el ${ddmm(dayKey(t.created_at))} a las ${formatTime(t.created_at)}.`
                    : t.type === 'migration'
                      ? `${userName(t.user_id)} pasó a su propia tarjeta ${stamps(t.quantity)} de una tarjeta de cartón el ${ddmm(dayKey(t.created_at))}.`
                      : `${userName(t.user_id)} se dio ${stamps(t.quantity)} en su propia tarjeta el ${ddmm(dayKey(t.created_at))} a las ${formatTime(t.created_at)}.`,
            link: cardLink(t.card_id, t.created_at, t.created_at),
            photo: t.has_photo ? { cardId: t.card_id, transactionId: t.id } : undefined,
        });
    }

    // ── Migración de tarjetas de cartón (FID-26) ──────────────────────
    const migrations = txs.filter((t) => t.type === 'migration' && recent(t.created_at));
    // Cartón lleno: la migración dejó el premio listo.
    for (const t of migrations.filter((m) => m.metadata?.completedCard)) {
        out.set(`migfull:${t.id}`, {
            key: `migfull:${t.id}`,
            kind: 'migration_full',
            at: new Date(t.created_at),
            title: 'Tarjeta de cartón llena',
            detail: `${userName(t.user_id)} pasó ${stamps(t.quantity)} del cartón de ${customerName(cardById.get(t.card_id))} el ${ddmm(dayKey(t.created_at))} y su tarjeta quedó con el premio listo.`,
            link: cardLink(t.card_id, t.created_at, t.created_at),
            person: person(t.user_id),
            photo: t.has_photo ? { cardId: t.card_id, transactionId: t.id } : undefined,
        });
    }
    // Muchas tarjetas de cartón pasadas por la misma persona en un día.
    for (const [key, list] of groupBy(migrations.filter((t) => t.user_id), (t) => `${t.user_id}:${dayKey(t.created_at)}`)) {
        if (list.length <= RULES.MIGRATIONS_PER_DAY) continue;
        const [userId, day] = [list[0].user_id, dayKey(list[0].created_at)];
        out.set(`migmany:${key}`, {
            key: `migmany:${key}`,
            kind: 'many_migrations',
            at: new Date(list[list.length - 1].created_at),
            title: 'Muchas tarjetas de cartón pasadas',
            detail: `${userName(userId)} pasó ${list.length} tarjetas de cartón el ${ddmm(day)} (${stamps(list.reduce((s, t) => s + t.quantity, 0))} en total).`,
            link: { userId, type: 'migration', from: day, to: day },
            person: person(userId),
        });
    }

    // ── Registros de clientes ─────────────────────────────────────────
    // 14. Muchos clientes registrados desde el panel por la misma persona en una hora.
    const panelSignups = customers.filter((c) => c.source === 'panel' && c.consent_registered_by);
    for (const [userId, list] of groupBy(panelSignups, (c) => c.consent_registered_by)) {
        slidingWindows(list, HOUR_MS, RULES.SIGNUPS_PER_HOUR, () => 1, (win) => {
            const day = dayKey(win[win.length - 1].created_at);
            upsert(
                out,
                {
                    key: `signups:${userId}:${day}`,
                    kind: 'many_signups',
                    at: new Date(win[win.length - 1].created_at),
                    title: 'Muchos clientes registrados en una hora',
                    detail: `${userName(userId)} registró ${win.length} clientes en menos de una hora el ${ddmm(day)}: ${win
                        .slice(0, 4)
                        .map((c) => c.name)
                        .join(', ')}${win.length > 4 ? '…' : ''}.`,
                    link: { href: '/panel/clientes' },
                    person: person(userId),
                },
                win.length
            );
        });
    }

    // 16. Registros por QR con celulares casi seguidos.
    const qrSignups = customers.filter((c) => c.source === 'qr' && c.phone);
    const byPrefix = groupBy(qrSignups, (c) => c.phone.slice(0, 7));
    for (const list of byPrefix.values()) {
        const sorted = [...list].sort((a, b) => Number(a.phone) - Number(b.phone));
        let group = [sorted[0]];
        const flush = () => {
            if (group.length >= 2) {
                const latest = group.reduce((a, c) => (ms(c.created_at) > ms(a.created_at) ? c : a));
                out.set(`phones:${group[0].phone}`, {
                    key: `phones:${group[0].phone}`,
                    kind: 'consecutive_phones',
                    at: new Date(latest.created_at),
                    title: 'Registros con celulares casi seguidos',
                    detail: `${group.length} registros por QR con celulares casi seguidos: ${group
                        .slice(0, 4)
                        .map((c) => `${c.name} (${formatColombianMobile(c.phone)})`)
                        .join(', ')}${group.length > 4 ? '…' : ''}.`,
                    link: { href: '/panel/clientes' },
                });
            }
        };
        for (let i = 1; i < sorted.length; i += 1) {
            if (Number(sorted[i].phone) - Number(sorted[i - 1].phone) <= RULES.PHONE_GAP) group.push(sorted[i]);
            else {
                flush();
                group = [sorted[i]];
            }
        }
        flush();
    }

    // 17. Muchos registros por QR en una hora.
    slidingWindows(
        customers.filter((c) => c.source === 'qr'),
        HOUR_MS,
        RULES.QR_SIGNUPS_PER_HOUR,
        () => 1,
        (win) => {
            const day = dayKey(win[win.length - 1].created_at);
            upsert(
                out,
                {
                    key: `qrburst:${day}`,
                    kind: 'qr_signup_burst',
                    at: new Date(win[win.length - 1].created_at),
                    title: 'Muchos registros por QR en una hora',
                    detail: `${win.length} clientes se registraron por QR en menos de una hora el ${ddmm(day)}, ${between(win[0].created_at, win[win.length - 1].created_at)}.`,
                    link: { href: '/panel/clientes' },
                },
                win.length
            );
        }
    );

    // "p. m." al final ya trae su punto.
    return [...out.values()]
        .map(({ weight: _w, ...a }) => ({ ...a, detail: a.detail.replace(/\.\.$/, '.').replace(/…\.$/, '…') }))
        .sort((a, b) => ms(b.at) - ms(a.at));
}
