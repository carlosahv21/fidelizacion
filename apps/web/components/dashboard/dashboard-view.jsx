'use client';

import Link from 'next/link';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Info, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BarList, ColumnChart, Legend } from './charts';

const RANGE_OPTIONS = [
    { value: 'today', label: 'Hoy' },
    { value: '7d', label: '7 días' },
    { value: '30d', label: '30 días' },
    { value: 'month', label: 'Este mes' },
];

const COMPARED_TO = {
    today: 'ayer a esta hora',
    '7d': 'los 7 días anteriores',
    '30d': 'los 30 días anteriores',
    month: 'el mismo tramo del mes pasado',
};

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Cambio frente al periodo anterior. */
function Delta({ value, previous, range }) {
    const cmp = COMPARED_TO[range];
    if (value === previous) return <span className="text-muted-foreground">Igual que {cmp}</span>;
    const up = value > previous;
    const Icon = up ? ArrowUpRight : ArrowDownRight;
    const amount = previous === 0 ? `+${value}` : `${up ? '+' : '−'}${Math.round((Math.abs(value - previous) / previous) * 100)}%`;
    return (
        <span className="inline-flex flex-wrap items-center gap-x-1 text-muted-foreground">
            <span className={cn('inline-flex items-center gap-0.5 font-semibold', up ? 'text-success' : 'text-destructive')}>
                <Icon className="size-3.5" aria-hidden />
                {amount}
            </span>
            vs {cmp}
        </span>
    );
}

function Kpi({ label, value, footer, href, hint }) {
    const content = (
        <>
            <div className="flex items-start justify-between gap-2 text-[13px] font-medium text-muted-foreground">
                <span className="group/hint relative inline-flex items-center gap-1">
                    {label}
                    {hint && (
                        <>
                            <Info className="size-3.5 opacity-60" aria-hidden />
                            <span
                                role="tooltip"
                                className="pointer-events-none absolute bottom-full left-0 z-10 mb-1.5 hidden w-max max-w-[220px] rounded-md bg-navy px-2.5 py-1.5 text-[11.5px] leading-snug font-normal text-white shadow-md group-hover/hint:block"
                            >
                                {hint}
                            </span>
                        </>
                    )}
                </span>
                {href && <ArrowRight className="size-3.5 shrink-0 opacity-0 transition group-hover:opacity-100" aria-hidden />}
            </div>
            <div className="mt-1 font-display text-[28px] leading-[1.1] font-extrabold">{value.toLocaleString('es-CO')}</div>
            {footer && <div className="mt-1.5 text-xs">{footer}</div>}
        </>
    );
    const className = 'group rounded-2xl border bg-card px-4 py-3.5';
    return href ? (
        <Link href={href} className={cn(className, 'transition hover:border-accent/50 hover:bg-muted/40')}>
            {content}
        </Link>
    ) : (
        <div className={className}>{content}</div>
    );
}

function Panel({ title, description, children, className }) {
    return (
        <section className={cn('rounded-2xl border bg-card px-5 py-4', className)}>
            <h2 className="font-display text-[16px] font-bold">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
            <div className="mt-4">{children}</div>
        </section>
    );
}

const Empty = ({ children }) => <p className="py-8 text-center text-sm text-muted-foreground">{children}</p>;

const hourLabel = (h) => (h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`);
const hourLong = (h) => `${h === 0 ? 12 : h > 12 ? h - 12 : h}:00 ${h < 12 ? 'a. m.' : 'p. m.'}`;

const DAILY_SERIES = [
    { key: 'stamps', label: 'Sellos', className: 'bg-accent' },
    { key: 'visits', label: 'Visitas', className: 'bg-primary' },
];
const SIGNUP_SERIES = [
    { key: 'signupsQr', label: 'Por QR', className: 'bg-accent' },
    { key: 'signupsPanel', label: 'Desde el panel', className: 'bg-navy/70' },
];
const HOUR_SERIES = [{ key: 'stamps', label: 'Sellos', className: 'bg-accent' }];

function HoursChart({ hours }) {
    const withData = hours.filter((h) => h.stamps > 0);
    if (withData.length === 0) return <Empty>Aún no hay sellos en este periodo.</Empty>;
    // De 6 a. m. a 9 p. m., ampliado si hubo sellos por fuera.
    const first = Math.min(6, withData[0].hour);
    const last = Math.max(21, withData[withData.length - 1].hour);
    const data = hours.slice(first, last + 1).map((h) => ({ label: hourLong(h.hour), short: hourLabel(h.hour), values: { stamps: h.stamps } }));
    const peak = withData.reduce((a, b) => (b.stamps > a.stamps ? b : a));
    return (
        <>
            <ColumnChart data={data} series={HOUR_SERIES} labelEvery={3} height={140} />
            <p className="mt-3 text-xs text-muted-foreground">
                Hora con más sellos: <span className="font-semibold text-foreground">{hourLong(peak.hour)}</span> ({plural(peak.stamps, 'sello', 'sellos')})
            </p>
        </>
    );
}

function dailyData(daily, keys) {
    return daily.map((d) => {
        const [, m, day] = d.date.split('-');
        return { label: `${day}/${m}`, short: String(Number(day)), values: Object.fromEntries(keys.map((k) => [k, d[k]])) };
    });
}

/** Dashboard del comercio (FID-27). */
export function DashboardView({ data, isOwner, range, onRangeChange, loading }) {
    const { kpis } = data;
    const movimientos = (type) => `/panel/movimientos?type=${type}&range=custom&from=${data.fromDate}&to=${data.toDate}`;
    const labelEvery = data.daily ? Math.max(1, Math.ceil(data.daily.length / 10)) : 1;
    const hasDailyActivity = data.daily?.some((d) => d.stamps > 0);
    const hasSignups = data.daily?.some((d) => d.signupsQr + d.signupsPanel > 0);

    return (
        <div className={cn('flex flex-col gap-[18px]', loading && 'opacity-60 transition-opacity')}>
            {isOwner ? (
                <div className="flex items-center gap-3">
                    <div role="radiogroup" aria-label="Periodo" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-0.5">
                        {RANGE_OPTIONS.map((o) => (
                            <button
                                key={o.value}
                                type="button"
                                role="radio"
                                aria-checked={range === o.value}
                                onClick={() => onRangeChange(o.value)}
                                className={cn(
                                    'shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition',
                                    range === o.value ? 'border-navy bg-navy text-white' : 'bg-card hover:bg-muted'
                                )}
                            >
                                {o.label}
                            </button>
                        ))}
                    </div>
                    {loading && <Loader2 className="size-4 animate-spin text-accent" aria-label="Actualizando" />}
                </div>
            ) : (
                <h2 className="font-display text-[18px] font-bold">Hoy</h2>
            )}

            <div className={cn('grid grid-cols-2 gap-3', isOwner ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
                {!isOwner && data.mine && (
                    <>
                        <Kpi label="Tus sellos" value={data.mine.stamps} footer={<span className="text-muted-foreground">Los que diste tú hoy</span>} />
                        <Kpi label="Tus canjes" value={data.mine.redemptions} footer={<span className="text-muted-foreground">Premios que entregaste hoy</span>} />
                    </>
                )}
                {isOwner && (
                    <Kpi
                        label="Clientes nuevos" hint="Clientes que se registraron en el periodo, por QR o desde el panel."
                        value={kpis.newCustomers.value}
                        footer={<Delta {...kpis.newCustomers} range={data.range} />}
                        href="/panel/clientes"
                    />
                )}
                <Kpi label="Visitas" hint="Cada cliente cuenta una vez por cada día en que recibió sello." value={kpis.visits.value} footer={<Delta {...kpis.visits} range={data.range} />} />
                <Kpi
                    label={isOwner ? 'Sellos dados' : 'Sellos del negocio'} hint="Todos los sellos entregados en el periodo. Los que se deshicieron no cuentan."
                    value={kpis.stamps.value}
                    footer={<Delta {...kpis.stamps} range={data.range} />}
                    href={isOwner ? movimientos('stamp') : undefined}
                />
                {isOwner && (
                    <Kpi
                        label="Premios canjeados" hint="Premios entregados en el periodo. Los canjes deshechos no cuentan."
                        value={kpis.redemptions.value}
                        footer={<Delta {...kpis.redemptions} range={data.range} />}
                        href={movimientos('redemption')}
                    />
                )}
                <Kpi
                    label="Premios listos" hint="Tarjetas completas que el cliente todavía no ha canjeado."
                    value={kpis.rewardsReady.value}
                    footer={<span className="text-muted-foreground">Sin reclamar, hoy</span>}
                    href="/panel/clientes?filtro=ready"
                />
                {isOwner && (
                    <Kpi label="Clientes activos" hint="Clientes que recibieron al menos un sello en los últimos 30 días." value={kpis.activeCustomers.value} footer={<span className="text-muted-foreground">Con sello en los últimos 30 días</span>} />
                )}
                {isOwner && kpis.inactiveCustomers && (
                    <Kpi
                        label="Clientes sin venir"
                        value={kpis.inactiveCustomers.value}
                        hint="Llevan más días sin venir de los que configuraste en Programas. Les llega un recordatorio a su Wallet y vuelven a estar activos con su próximo sello."
                        footer={<span className="text-muted-foreground">Hoy, según tus días en Programas</span>}
                        href="/panel/clientes?filtro=inactive"
                    />
                )}
                {isOwner && kpis.recoveredCustomers && (
                    <Kpi
                        label="Clientes recuperados"
                        value={kpis.recoveredCustomers.value}
                        hint="Volvieron (recibieron un sello) dentro de los 14 días siguientes a un recordatorio."
                        footer={<Delta {...kpis.recoveredCustomers} range={data.range} />}
                    />
                )}
            </div>

            <div className="grid items-start gap-3.5 lg:grid-cols-2">
                {data.daily && (
                    <Panel title="Sellos y visitas por día" description="Visitas: clientes distintos que recibieron sello ese día.">
                        {hasDailyActivity ? (
                            <div className="grid gap-3">
                                <ColumnChart data={dailyData(data.daily, ['stamps', 'visits'])} series={DAILY_SERIES} labelEvery={labelEvery} />
                                <Legend series={DAILY_SERIES} />
                            </div>
                        ) : (
                            <Empty>Aún no hay sellos en estos días.</Empty>
                        )}
                    </Panel>
                )}
                {data.daily && (
                    <Panel title="Registros por día" description="Clientes nuevos según cómo llegaron.">
                        {hasSignups ? (
                            <div className="grid gap-3">
                                <ColumnChart data={dailyData(data.daily, ['signupsQr', 'signupsPanel'])} series={SIGNUP_SERIES} stacked labelEvery={labelEvery} />
                                <Legend series={SIGNUP_SERIES} />
                            </div>
                        ) : (
                            <Empty>No hubo registros en estos días.</Empty>
                        )}
                    </Panel>
                )}
                <Panel title="Horas pico" description={isOwner && data.range !== 'today' ? 'Sellos por hora del día en el periodo.' : 'Sellos por hora de hoy.'}>
                    <HoursChart hours={data.hours} />
                </Panel>
                {data.topCustomers && (
                    <Panel title="Clientes más fieles" description="Los 5 con más sellos en el periodo.">
                        {data.topCustomers.length ? (
                            <BarList
                                items={data.topCustomers.map((c) => ({
                                    id: c.id,
                                    label: c.inTrash ? `${c.name} (papelera)` : c.name,
                                    value: c.stamps,
                                    detail: plural(c.stamps, 'sello', 'sellos'),
                                }))}
                            />
                        ) : (
                            <Empty>Aún no hay sellos en este periodo.</Empty>
                        )}
                    </Panel>
                )}
                {data.employees && (
                    <Panel title="Actividad del equipo" description="Sellos y canjes por persona en el periodo.">
                        {data.employees.length ? (
                            <BarList
                                barClassName="bg-navy/70"
                                items={data.employees.map((u) => ({
                                    id: u.id,
                                    label: u.name,
                                    value: u.stamps,
                                    detail: `${plural(u.stamps, 'sello', 'sellos')} · ${plural(u.redemptions, 'canje', 'canjes')}`,
                                }))}
                            />
                        ) : (
                            <Empty>Nadie del equipo ha sellado en este periodo.</Empty>
                        )}
                    </Panel>
                )}
            </div>
        </div>
    );
}
