// Notificaciones del panel (FID-48): crear avisos desde los eventos y leerlos.
import AppError from '#shared/utils/AppError.js';
import { APP_TIMEZONE, NOTIFICATION_AUDIENCES, isUuid } from '@rebono/shared';
import {
    clearReads,
    countForUser,
    listForUser,
    markAllRead as markAllReadRepo,
    markRead as markReadRepo,
    setTitle,
    unreadCountForUser,
    upsert,
} from './notifications.repository.js';

const _dayFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Fecha local de Colombia, "2026-12-05": sirve de clave para los avisos agrupados por día. */
export const localDay = (date = new Date()) => _dayFormatter.format(date);

const clip = (value, max) => (value == null ? null : String(value).slice(0, max));

/**
 * Crea o actualiza una notificación. Nunca lanza: un aviso que falla no debe
 * tumbar la acción que lo provocó (se registra en el log y ya).
 *
 * @param {object} n
 * @param {string|null} n.merchantId  null = aviso de Rebono para todos los comercios.
 * @param {string} n.kind             NOTIFICATION_KINDS.*
 * @param {string} n.dedupeKey        la misma clave actualiza en vez de repetir.
 * @param {string|((count:number)=>string)} n.title  función si depende del conteo.
 * @param {'replace'|'increment'|'once'} [n.mode='replace']
 * @param {number} [n.count=1]        en 'increment', cuánto suma.
 */
export async function notify({ merchantId, kind, dedupeKey, title, body = null, link = null, audience = NOTIFICATION_AUDIENCES.OWNER, mode = 'replace', count = 1 }) {
    try {
        const titleFor = (c) => clip(typeof title === 'function' ? title(c) : title, 160);
        const result = await upsert(
            {
                merchant_id: merchantId ?? null,
                audience,
                kind,
                title: titleFor(count),
                body: clip(body, 500),
                link: clip(link, 300),
                dedupe_key: clip(dedupeKey, 200),
                count,
            },
            mode
        );
        if (result && mode === 'increment' && !result.created) {
            if (typeof title === 'function') await setTitle(result.id, titleFor(result.count));
            await clearReads(result.id);
        }
        return result;
    } catch (err) {
        console.error(`[Notificaciones] No se pudo crear "${kind}": ${err.message}`);
        return null;
    }
}

const viewerOf = (req) => ({ merchantId: req.merchantId, role: req.user.role, userId: req.user.id });

const PAGE_SIZE_MAX = 50;

export async function getNotifications(req, { page = 1, pageSize = 20 } = {}) {
    const limit = Math.min(Math.max(Number(pageSize) || 20, 1), PAGE_SIZE_MAX);
    const current = Math.max(Number(page) || 1, 1);
    const viewer = viewerOf(req);
    const [rows, total, unread] = await Promise.all([
        listForUser(viewer, { limit, offset: (current - 1) * limit }),
        countForUser(viewer),
        unreadCountForUser(viewer),
    ]);
    return {
        items: rows.map((r) => ({
            id: r.id,
            kind: r.kind,
            title: r.title,
            body: r.body,
            link: r.link,
            count: r.count,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
            read: Boolean(r.read_at),
        })),
        page: current,
        pageSize: limit,
        total,
        unread,
    };
}

export async function getUnreadCount(req) {
    return { unread: await unreadCountForUser(viewerOf(req)) };
}

export async function markRead(req, id) {
    if (!isUuid(id) || !(await markReadRepo(viewerOf(req), id))) {
        throw new AppError('Notificación no encontrada', 404, 'NOTIFICATION_NOT_FOUND');
    }
    return getUnreadCount(req);
}

export async function markAllRead(req) {
    const marked = await markAllReadRepo(viewerOf(req));
    return { marked, unread: 0 };
}
