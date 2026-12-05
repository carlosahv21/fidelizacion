'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    BarChart3,
    Bell,
    Gift,
    House,
    Layers,
    LogOut,
    Megaphone,
    Printer,
    ScanLine,
    History,
    ShieldAlert,
    Settings,
    Trash2,
    UserRound,
    Users,
} from 'lucide-react';
import { alertsApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { ROLE_LABELS, initialsOf } from '@/lib/session-context';
import { ROLES } from '@rebono/shared';
import { MerchantAvatar } from '@/components/panel/merchant-avatar';
import { RebonoBrand } from '@/components/brand/rebono-brand';
import { SoonBadge } from '@/components/ui/soon-badge';
import { NotificationBell } from '@/components/notifications/notification-bell';
import { useNotifications } from '@/components/notifications/notifications-context';

// Secciones del mockup 1a. Sin href = aún no existe (chip "Pronto").
const MAIN_NAV = [
    { label: 'Inicio', icon: House, href: '/panel' },
    { label: 'Escáner', icon: ScanLine, href: '/panel/escaner' },
    { label: 'Programas', icon: Layers, href: '/panel/programas' },
    { label: 'Clientes', icon: Users, href: '/panel/clientes' },
    { label: 'Recompensas', icon: Gift },
    { label: 'Analítica', icon: BarChart3 },
    { label: 'Marketing', icon: Megaphone },
    { label: 'Material promocional', icon: Printer, href: '/panel/material' },
];

// Notificaciones (FID-48) es de todos. Movimientos (FID-24), Equipo (FID-13),
// Configuración (FID-12) y Papelera (FID-28) son solo del dueño.
const NOTIFICATIONS_ITEM = { label: 'Notificaciones', icon: Bell, href: '/panel/notificaciones', badge: 'notifications' };
const secondaryNav = (role) =>
    role === ROLES.OWNER
        ? [
              NOTIFICATIONS_ITEM,
              { label: 'Por revisar', icon: ShieldAlert, href: '/panel/actividad', badge: 'alerts' },
              { label: 'Movimientos', icon: History, href: '/panel/movimientos' },
              { label: 'Equipo', icon: UserRound, href: '/panel/equipo' },
              { label: 'Configuración', icon: Settings, href: '/panel/configuracion' },
              { label: 'Papelera', icon: Trash2, href: '/panel/papelera' },
          ]
        : [NOTIFICATIONS_ITEM];

function NavItem({ item, active, onNavigate, count }) {
    const Icon = item.icon;
    const base = 'flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm';

    if (!item.href) {
        return (
            <div aria-disabled="true" title="Disponible pronto" className={cn(base, 'cursor-not-allowed text-navy-muted/60')}>
                <Icon className="size-[18px] shrink-0" aria-hidden />
                <span className="truncate">{item.label}</span>
                <SoonBadge className="ml-auto" />
            </div>
        );
    }

    return (
        <Link
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={cn(
                base,
                active ? 'bg-primary font-semibold text-navy' : 'text-navy-muted hover:bg-white/5 hover:text-white'
            )}
        >
            <Icon className="size-[18px] shrink-0" aria-hidden />
            <span className="truncate">{item.label}</span>
            {count > 0 && (
                <span className="ml-auto rounded-full bg-amber-400 px-1.5 py-px text-[11px] font-bold text-navy" aria-label={`${count} pendientes`}>
                    {count}
                </span>
            )}
        </Link>
    );
}

/**
 * Alertas pendientes para el número del menú (FID-25). Se consulta al cambiar de
 * página y cuando el dueño revisa una (evento rebono:alerts-changed).
 */
function usePendingAlerts(enabled, pathname) {
    const [count, setCount] = useState(0);
    useEffect(() => {
        if (!enabled) return undefined;
        let alive = true;
        const load = () =>
            alertsApi
                .count()
                .then((data) => alive && setCount(data.pending))
                .catch(() => {});
        load();
        window.addEventListener('rebono:alerts-changed', load);
        return () => {
            alive = false;
            window.removeEventListener('rebono:alerts-changed', load);
        };
    }, [enabled, pathname]);
    return count;
}

/**
 * Barra lateral navy del panel (mockup 1a). Se usa fija en escritorio y dentro del panel móvil.
 * showBell: la campana de notificaciones junto al logo (en celular va en el encabezado).
 */
export function Sidebar({ session, onLogout, loggingOut, onNavigate, showBell = false }) {
    const pathname = usePathname();
    const { user, merchant } = session;
    const alertCount = usePendingAlerts(user.role === ROLES.OWNER, pathname);
    const { unread } = useNotifications();
    const badgeCount = { alerts: alertCount, notifications: unread };

    return (
        <div className="flex h-full flex-col gap-1 overflow-y-auto bg-navy px-3.5 py-[22px] text-navy-muted">
            <div className="flex items-start justify-between gap-2 pb-[18px]">
                <RebonoBrand className="px-2" />
                {showBell && <NotificationBell />}
            </div>

            {merchant && (
                <div className="mb-3.5 flex items-center gap-2.5 rounded-xl border border-navy-border px-3 py-2.5">
                    <MerchantAvatar name={merchant.name} logoUrl={merchant.logoUrl} brandColor={merchant.brandColor} />
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-semibold text-white">{merchant.name}</div>
                        <div className="text-[11px] text-navy-subtle">Tu comercio</div>
                    </div>
                </div>
            )}

            <nav aria-label="Secciones del panel" className="flex flex-col gap-1">
                {MAIN_NAV.map((item) => (
                    <NavItem key={item.label} item={item} active={item.href === pathname} onNavigate={onNavigate} />
                ))}
                {secondaryNav(user.role).length > 0 && <div className="mx-2 my-2.5 h-px bg-navy-border" />}
                {secondaryNav(user.role).map((item) => (
                    <NavItem
                        key={item.label}
                        item={item}
                        active={item.href === pathname}
                        onNavigate={onNavigate}
                        count={badgeCount[item.badge] ?? 0}
                    />
                ))}
            </nav>

            <div className="mt-auto border-t border-navy-border pt-4">
                <Link
                    href="/panel/cuenta"
                    onClick={onNavigate}
                    title="Mi cuenta"
                    aria-current={pathname === '/panel/cuenta' ? 'page' : undefined}
                    className={cn(
                        'flex items-center gap-2.5 rounded-[10px] px-2 py-1.5 transition-colors hover:bg-white/5',
                        pathname === '/panel/cuenta' && 'bg-white/10'
                    )}
                >
                    <div className="grid size-8 shrink-0 place-items-center rounded-full bg-navy-border text-xs font-bold text-white">
                        {initialsOf(user.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-semibold text-white">{user.name}</div>
                        <div className="text-[11px] text-navy-subtle">{ROLE_LABELS[user.role] ?? user.role} · Mi cuenta</div>
                    </div>
                </Link>
                <button
                    type="button"
                    onClick={onLogout}
                    disabled={loggingOut}
                    className="mt-3 flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm text-navy-muted transition-colors hover:bg-white/5 hover:text-white disabled:opacity-50"
                >
                    <LogOut className="size-[18px]" aria-hidden />
                    Cerrar sesión
                </button>
            </div>
        </div>
    );
}
