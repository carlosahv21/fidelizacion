// Gráficas sencillas del dashboard (FID-27), sin librería: barras con CSS.
import { cn } from '@/lib/utils';

/**
 * Columnas verticales. data: [{ label, values: { key: número } }];
 * series: [{ key, label, className }]. `stacked` apila las series; si no, van lado a lado.
 * `labelEvery`: cada cuántas columnas se escribe la etiqueta del eje.
 */
export function ColumnChart({ data, series, stacked = false, labelEvery = 1, height = 160, valueLabel = (v) => v }) {
    const totals = data.map((d) => (stacked ? series.reduce((sum, s) => sum + (d.values[s.key] ?? 0), 0) : Math.max(...series.map((s) => d.values[s.key] ?? 0))));
    const max = Math.max(1, ...totals);

    return (
        <div>
            <div className="flex items-end gap-[3px]" style={{ height }} role="img" aria-label="Gráfica de barras">
                {data.map((d) => {
                    const tip = `${d.label}: ${series.map((s) => `${s.label} ${valueLabel(d.values[s.key] ?? 0)}`).join(', ')}`;
                    return (
                        <div key={d.label} title={tip} className={cn('flex h-full min-w-0 flex-1', stacked ? 'flex-col-reverse justify-start' : 'items-end justify-center gap-px')}>
                            {series.map((s) => {
                                const v = d.values[s.key] ?? 0;
                                const pct = (v / max) * 100;
                                return (
                                    <div
                                        key={s.key}
                                        className={cn(stacked ? 'w-full rounded-[2px]' : 'min-w-0 flex-1 rounded-t-[3px]', v > 0 ? s.className : 'bg-transparent')}
                                        style={{ height: `${v > 0 ? Math.max(pct, 2) : 0}%` }}
                                    />
                                );
                            })}
                        </div>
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
