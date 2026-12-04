'use client';

// Gráficas sencillas del dashboard (FID-27), sin librería: barras con CSS.
import { useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Columnas verticales. data: [{ label, short?, values: { key: número } }];
 * series: [{ key, label, className }]. `stacked` apila las series; si no, van lado a lado.
 * `labelEvery`: cada cuántas columnas se escribe la etiqueta del eje.
 * Al pasar el mouse (o tocar en el celular) una columna se muestra su detalle.
 */
export function ColumnChart({ data, series, stacked = false, labelEvery = 1, height = 160, valueLabel = (v) => v }) {
    const [active, setActive] = useState(null);
    const totals = data.map((d) => (stacked ? series.reduce((sum, s) => sum + (d.values[s.key] ?? 0), 0) : Math.max(...series.map((s) => d.values[s.key] ?? 0))));
    const max = Math.max(1, ...totals);
    const current = active === null ? null : data[active];

    // El globo se centra en la columna; en los bordes se alinea para no salirse.
    const position = active === null ? null : (active + 0.5) / data.length;
    const tooltipStyle =
        position === null
            ? undefined
            : position < 0.2
              ? { left: 0 }
              : position > 0.8
                ? { right: 0 }
                : { left: `${position * 100}%`, transform: 'translateX(-50%)' };

    return (
        <div className="relative" onMouseLeave={() => setActive(null)}>
            {current && (
                <div
                    role="status"
                    className="pointer-events-none absolute -top-2 z-10 min-w-[130px] -translate-y-full rounded-lg bg-navy px-3 py-2 text-xs text-white shadow-lg"
                    style={tooltipStyle}
                >
                    <div className="mb-1 font-semibold">{current.label}</div>
                    {series.map((s) => (
                        <div key={s.key} className="flex items-center justify-between gap-4">
                            <span className="inline-flex items-center gap-1.5 text-navy-muted">
                                <span className={cn('size-2 rounded-sm', s.className)} aria-hidden />
                                {s.label}
                            </span>
                            <span className="font-semibold">{valueLabel(current.values[s.key] ?? 0)}</span>
                        </div>
                    ))}
                </div>
            )}
            <div className="flex items-end gap-[3px]" style={{ height }}>
                {data.map((d, i) => {
                    const tip = `${d.label}: ${series.map((s) => `${s.label} ${valueLabel(d.values[s.key] ?? 0)}`).join(', ')}`;
                    return (
                        <button
                            key={d.label}
                            type="button"
                            aria-label={tip}
                            onMouseEnter={() => setActive(i)}
                            onFocus={() => setActive(i)}
                            onBlur={() => setActive(null)}
                            onClick={() => setActive((a) => (a === i ? null : i))}
                            className={cn(
                                'flex h-full min-w-0 flex-1 cursor-default rounded-t-[4px] outline-none',
                                stacked ? 'flex-col-reverse justify-start' : 'items-end justify-center gap-px',
                                active === i && 'bg-muted/70'
                            )}
                        >
                            {series.map((s) => {
                                const v = d.values[s.key] ?? 0;
                                const pct = (v / max) * 100;
                                return (
                                    <span
                                        key={s.key}
                                        className={cn('block', stacked ? 'w-full rounded-[2px]' : 'min-w-0 flex-1 rounded-t-[3px]', v > 0 ? s.className : 'bg-transparent')}
                                        style={{ height: `${v > 0 ? Math.max(pct, 2) : 0}%` }}
                                    />
                                );
                            })}
                        </button>
                    );
                })}
            </div>
            <div className="mt-1.5 flex gap-[3px] border-t pt-1.5">
                {data.map((d, i) => (
                    <div key={d.label} className="min-w-0 flex-1 text-center text-[10.5px] whitespace-nowrap text-muted-foreground">
                        {i % labelEvery === 0 ? d.short ?? d.label : ''}
                    </div>
                ))}
            </div>
        </div>
    );
}

export function Legend({ series }) {
    return (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {series.map((s) => (
                <span key={s.key} className="inline-flex items-center gap-1.5">
                    <span className={cn('size-2.5 rounded-sm', s.className)} aria-hidden />
                    {s.label}
                </span>
            ))}
        </div>
    );
}

/** Lista con barras horizontales: [{ id, label, value, detail? }]. */
export function BarList({ items, barClassName = 'bg-accent/80' }) {
    const max = Math.max(1, ...items.map((i) => i.value));
    return (
        <ul className="grid gap-2.5">
            {items.map((item) => (
                <li key={item.id} className="grid gap-1">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="truncate font-medium">{item.label}</span>
                        <span className="shrink-0 font-semibold">{item.detail ?? item.value}</span>
                    </div>
                    <div className="h-2 rounded-full bg-muted">
                        <div className={cn('h-2 rounded-full', barClassName)} style={{ width: `${Math.max((item.value / max) * 100, item.value > 0 ? 3 : 0)}%` }} />
                    </div>
                </li>
            ))}
        </ul>
    );
}
