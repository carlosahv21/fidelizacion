'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, Loader2 } from 'lucide-react';
import { notificationsApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { NotificationItem } from './notification-item';
import { notifyNotificationsChanged, useNotifications } from './notifications-context';

const PANEL_WIDTH = 380;
const PANEL_ITEMS = 10;

/** Abre la pantalla de la notificación y la deja leída. */
export function useOpenNotification(onDone) {
    const router = useRouter();
    return useCallback(
        async (item) => {
            if (!item.read) {
                try {
                    await notificationsApi.markRead(item.id);
                } catch {
                    // Si falla, igual se navega: se marcará en otro momento.
                }
                notifyNotificationsChanged();
            }
            onDone?.(item);
            if (item.link) router.push(item.link);
        },
        [router, onDone]
    );
}

/**
 * Campana del panel (FID-48) con el número de sin leer. Al abrirla muestra las
 * últimas notificaciones. Va sobre fondo navy (barra lateral y encabezado móvil).
 */
export function NotificationBell({ className }) {
    const { unread } = useNotifications();
    const [open, setOpen] = useState(false);
    const [items, setItems] = useState(null);
    const [error, setError] = useState(null);
    const [markingAll, setMarkingAll] = useState(false);
    const [position, setPosition] = useState(null);
    const buttonRef = useRef(null);
    const panelRef = useRef(null);

    const load = useCallback(() => {
        setError(null);
        notificationsApi
            .list({ page: 1, pageSize: PANEL_ITEMS })
            .then((data) => setItems(data.items))
            .catch((err) => setError(err.message));
    }, []);

    const close = useCallback(() => setOpen(false), []);
    const openItem = useOpenNotification(close);

    // Al abrir (y si llega algo nuevo con el panel abierto) se recarga la lista.
    useEffect(() => {
        if (open) load();
    }, [open, unread, load]);

    // Posición: debajo de la campana; en celular ocupa el ancho de la pantalla.
    useLayoutEffect(() => {
        if (!open || !buttonRef.current) return undefined;
        const place = () => {
            const rect = buttonRef.current.getBoundingClientRect();
            const mobile = window.innerWidth < 768;
            setPosition(
                mobile
                    ? { top: rect.bottom + 8, left: 8, right: 8 }
                    : { top: rect.bottom + 8, left: Math.min(rect.left, window.innerWidth - PANEL_WIDTH - 16), width: PANEL_WIDTH }
            );
        };
        place();
        window.addEventListener('resize', place);
        return () => window.removeEventListener('resize', place);
    }, [open]);

    // Clic afuera o Escape: se cierra.
    useEffect(() => {
        if (!open) return undefined;
        const onPointer = (e) => {
            if (panelRef.current?.contains(e.target) || buttonRef.current?.contains(e.target)) return;
            setOpen(false);
        };
        const onKey = (e) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('pointerdown', onPointer);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('pointerdown', onPointer);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const markAll = async () => {
        setMarkingAll(true);
        try {
            await notificationsApi.markAllRead();
            setItems((list) => list?.map((i) => ({ ...i, read: true })) ?? list);
            notifyNotificationsChanged();
        } catch (err) {
            setError(err.message);
        } finally {
            setMarkingAll(false);
        }
    };

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-label={unread > 0 ? `Notificaciones, ${unread} sin leer` : 'Notificaciones'}
                aria-expanded={open}
                aria-haspopup="dialog"
                className={cn('relative grid size-10 place-items-center rounded-xl text-white hover:bg-white/5', open && 'bg-white/10', className)}
            >
                <Bell className="size-5" aria-hidden />
                {unread > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-5 rounded-full bg-amber-400 px-1 text-center text-[11px] leading-5 font-bold text-navy">
                        {unread > 99 ? '99+' : unread}
                    </span>
                )}
            </button>

            {open &&
                position &&
                createPortal(
                    <div
                        ref={panelRef}
                        role="dialog"
                        aria-label="Notificaciones"
                        style={position}
                        className="fixed z-50 flex max-h-[min(560px,calc(100dvh-90px))] flex-col overflow-hidden rounded-2xl border bg-card text-foreground shadow-xl"
                    >
                        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
                            <h2 className="font-display text-[15px] font-bold">Notificaciones</h2>
                            <button
                                type="button"
                                onClick={markAll}
                                disabled={markingAll || unread === 0}
                                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-link hover:text-link-hover disabled:opacity-40"
                            >
                                {markingAll ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <CheckCheck className="size-4" aria-hidden />}
                                Marcar todas como leídas
                            </button>
                        </div>

                        <div className="min-h-0 flex-1 divide-y overflow-y-auto">
                            {error && <p className="px-4 py-6 text-center text-sm text-destructive">{error}</p>}
                            {!error && items === null && (
                                <div className="grid place-items-center py-10">
                                    <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Cargando" />
                                </div>
                            )}
                            {!error && items?.length === 0 && (
                                <p className="px-4 py-10 text-center text-sm text-muted-foreground">No tienes notificaciones por ahora.</p>
                            )}
                            {items?.map((item) => (
                                <NotificationItem key={item.id} item={item} onOpen={openItem} compact />
                            ))}
                        </div>

                        <Link
                            href="/panel/notificaciones"
                            onClick={close}
                            className="border-t px-4 py-3 text-center text-[13px] font-semibold text-link hover:bg-muted hover:text-link-hover"
                        >
                            Ver todas
                        </Link>
                    </div>,
                    document.body
                )}
        </>
    );
}
