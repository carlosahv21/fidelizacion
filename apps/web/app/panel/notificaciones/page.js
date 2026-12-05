'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCheck, Loader2 } from 'lucide-react';
import { NOTIFICATION_RETENTION_DAYS } from '@rebono/shared';
import { notificationsApi } from '@/lib/api';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { NotificationItem } from '@/components/notifications/notification-item';
import { useOpenNotification } from '@/components/notifications/notification-bell';
import { notifyNotificationsChanged, useNotifications } from '@/components/notifications/notifications-context';

const PAGE_SIZE = 20;

// Historial de notificaciones (FID-48): dueño y empleado, cada uno ve las suyas.
export default function NotificationsPage() {
    const { unread } = useNotifications();
    const [items, setItems] = useState(null);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [loadingMore, setLoadingMore] = useState(false);
    const [markingAll, setMarkingAll] = useState(false);
    const [error, setError] = useState(null);

    const loadFirst = useCallback(() => {
        notificationsApi
            .list({ page: 1, pageSize: PAGE_SIZE })
            .then((data) => {
                setItems(data.items);
                setTotal(data.total);
                setPage(1);
            })
            .catch((err) => setError(err.message));
    }, []);

    // Se recarga si cambia el número de sin leer (llegó algo o se leyó desde la campana).
    useEffect(() => {
        loadFirst();
    }, [loadFirst, unread]);

    const loadMore = async () => {
        setLoadingMore(true);
        try {
            const data = await notificationsApi.list({ page: page + 1, pageSize: PAGE_SIZE });
            setItems((list) => {
                const seen = new Set(list.map((i) => i.id));
                return [...list, ...data.items.filter((i) => !seen.has(i.id))];
            });
            setTotal(data.total);
            setPage(data.page);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoadingMore(false);
        }
    };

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

    const openItem = useOpenNotification(
        useCallback((item) => setItems((list) => list?.map((i) => (i.id === item.id ? { ...i, read: true } : i)) ?? list), [])
    );

    return (
        <div className="flex max-w-3xl flex-col gap-[18px]">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Notificaciones</h1>
                    <p className="mt-1.5 text-sm text-muted-foreground">
                        Avisos de tu comercio. Se borran solos a los {NOTIFICATION_RETENTION_DAYS} días.
                    </p>
                </div>
                <Button variant="outline" size="sm" onClick={markAll} disabled={markingAll || unread === 0}>
                    {markingAll ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCheck aria-hidden />}
                    Marcar todas como leídas
                </Button>
            </div>

            {error && <Alert variant="destructive">{error}</Alert>}

            <section className="overflow-hidden rounded-2xl border bg-card">
                {items === null && !error && (
                    <div className="grid place-items-center py-14">
                        <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Cargando" />
                    </div>
                )}
                {items?.length === 0 && (
                    <p className="px-5 py-14 text-center text-sm text-muted-foreground">No tienes notificaciones por ahora.</p>
                )}
                {items?.length > 0 && (
                    <div className="divide-y">
                        {items.map((item) => (
                            <NotificationItem key={item.id} item={item} onOpen={openItem} />
                        ))}
                    </div>
                )}
            </section>

            {items && items.length < total && (
                <Button variant="outline" onClick={loadMore} disabled={loadingMore} className="self-center">
                    {loadingMore && <Loader2 className="animate-spin" aria-hidden />}
                    Cargar más
                </Button>
            )}
        </div>
    );
}
