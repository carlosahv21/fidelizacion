'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { NOTIFICATION_POLL_SECONDS } from '@rebono/shared';
import { notificationsApi } from '@/lib/api';

const NotificationsContext = createContext({ unread: 0, refresh: () => {} });

/** Avisa a la campana y al menú que algo cambió (p. ej. se marcaron como leídas). */
export const notifyNotificationsChanged = () => window.dispatchEvent(new Event('rebono:notifications-changed'));

/**
 * Número de notificaciones sin leer (FID-48), compartido por la campana de
 * escritorio, la del celular y el menú. Se consulta cada minuto con la pestaña
 * visible, al volver a ella y cuando algo avisa que cambió.
 */
export function NotificationsProvider({ children }) {
    const [unread, setUnread] = useState(0);

    const refresh = useCallback(() => {
        if (document.visibilityState === 'hidden') return;
        notificationsApi
            .unreadCount()
            .then((data) => setUnread(data.unread))
            .catch(() => {});
    }, []);

    useEffect(() => {
        refresh();
        const timer = setInterval(refresh, NOTIFICATION_POLL_SECONDS * 1000);
        const onVisible = () => document.visibilityState === 'visible' && refresh();
        document.addEventListener('visibilitychange', onVisible);
        window.addEventListener('rebono:notifications-changed', refresh);
        // Revisar una alerta deja leída su notificación.
        window.addEventListener('rebono:alerts-changed', refresh);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
            window.removeEventListener('rebono:notifications-changed', refresh);
            window.removeEventListener('rebono:alerts-changed', refresh);
        };
    }, [refresh]);

    return <NotificationsContext.Provider value={{ unread, setUnread, refresh }}>{children}</NotificationsContext.Provider>;
}

export const useNotifications = () => useContext(NotificationsContext);
