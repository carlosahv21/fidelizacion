'use client';

import { Bell, CloudOff, Gift, Lock, Megaphone, ShieldAlert, UserPlus, UserX } from 'lucide-react';
import { NOTIFICATION_KINDS, formatTime } from '@rebono/shared';
import { cn } from '@/lib/utils';

const ICONS = {
    [NOTIFICATION_KINDS.ALERT]: { icon: ShieldAlert, tone: 'bg-amber-100 text-amber-700' },
    [NOTIFICATION_KINDS.WALLET_ERROR]: { icon: CloudOff, tone: 'bg-red-100 text-red-700' },
    [NOTIFICATION_KINDS.NEW_CUSTOMERS]: { icon: UserPlus, tone: 'bg-emerald-100 text-emerald-700' },
    [NOTIFICATION_KINDS.EXPIRING_REWARDS]: { icon: Gift, tone: 'bg-violet-100 text-violet-700' },
    [NOTIFICATION_KINDS.INACTIVE_WEEKLY]: { icon: UserX, tone: 'bg-slate-100 text-slate-700' },
    [NOTIFICATION_KINDS.USER_LOCKED]: { icon: Lock, tone: 'bg-red-100 text-red-700' },
    [NOTIFICATION_KINDS.REBONO]: { icon: Megaphone, tone: 'bg-sky-100 text-sky-700' },
};

const _dateFormatter = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short' });

/** "hace 5 min", "hace 3 h", "ayer, 4:10 p. m.", "2 dic." */
export function formatWhen(value, now = Date.now()) {
    const date = new Date(value);
    const minutes = Math.floor((now - date.getTime()) / 60_000);
    if (minutes < 1) return 'ahora';
    if (minutes < 60) return `hace ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `hace ${hours} h`;
    if (hours < 48) return `ayer, ${formatTime(date)}`;
    return _dateFormatter.format(date);
}

/** Una notificación (FID-48): en la lista de la campana y en la página de historial. */
export function NotificationItem({ item, onOpen, compact = false }) {
    const { icon: Icon, tone } = ICONS[item.kind] ?? { icon: Bell, tone: 'bg-muted text-foreground' };
    return (
        <button
            type="button"
            onClick={() => onOpen(item)}
            className={cn(
                'flex w-full items-start gap-3 text-left transition-colors hover:bg-muted',
                compact ? 'px-4 py-3' : 'px-5 py-4',
                !item.read && 'bg-link/5'
            )}
        >
            <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', tone)}>
                <Icon className="size-[18px]" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
                <span className={cn('block text-sm leading-snug', item.read ? 'text-foreground' : 'font-semibold')}>{item.title}</span>
                {item.body && (
                    <span className={cn('mt-0.5 block text-[13px] text-muted-foreground', compact && 'line-clamp-2')}>{item.body}</span>
                )}
                <span className="mt-1 block text-xs text-muted-foreground">{formatWhen(item.updatedAt)}</span>
            </span>
            {!item.read && <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-link" aria-label="Sin leer" />}
        </button>
    );
}
