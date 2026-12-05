'use client';

import { cn } from '@/lib/utils';

const _dateTime = new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
});
const _date = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric' });

export const formatDateTime = (value) => (value ? _dateTime.format(new Date(value)) : '—');
export const formatDate = (value) => (value ? _date.format(new Date(value)) : '—');
export const formatNumber = (n) => new Intl.NumberFormat('es-CO').format(n ?? 0);

/** Título y descripción de una página del panel de administración. */
export function PageHeader({ title, description, actions }) {
    return (
        <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
                <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">{title}</h1>
                {description && <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>}
            </div>
            {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
    );
}

/** Cifra con etiqueta. */
export function Stat({ label, value, footer, className }) {
    return (
        <div className={cn('rounded-2xl border bg-card px-5 py-4', className)}>
            <div className="text-[13px] font-medium text-muted-foreground">{label}</div>
            <div className="mt-1 font-display text-[28px] leading-none font-extrabold">{typeof value === 'number' ? formatNumber(value) : value}</div>
            {footer && <div className="mt-2 text-xs text-muted-foreground">{footer}</div>}
        </div>
    );
}

export function StatusBadge({ status }) {
    const suspended = status === 'suspended';
    return (
        <span
            className={cn(
                'inline-flex rounded-full px-2 py-0.5 text-xs font-semibold',
                suspended ? 'bg-destructive/10 text-destructive' : 'bg-emerald-100 text-emerald-800'
            )}
        >
            {suspended ? 'Suspendido' : 'Activo'}
        </span>
    );
}

/** Caja blanca con título opcional. */
export function Section({ title, actions, children, className }) {
    return (
        <section className={cn('overflow-hidden rounded-2xl border bg-card', className)}>
            {(title || actions) && (
                <div className="flex items-center justify-between gap-2 border-b px-5 py-3">
                    {title && <h2 className="font-display text-[15px] font-bold">{title}</h2>}
                    {actions}
                </div>
            )}
            {children}
        </section>
    );
}
