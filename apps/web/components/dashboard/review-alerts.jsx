'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Clock, Gauge, RotateCcw, ShieldAlert, ShieldCheck, UserRound, Zap } from 'lucide-react';
import { alertsApi } from '@/lib/api';
import { Button } from '@/components/ui/button';

const ICONS = {
    fast_completion: Zap,
    same_person_redeem: UserRound,
    many_undos: RotateCcw,
    stamp_burst: Gauge,
    self_stamp: ShieldAlert,
};

const dateFormat = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short' });

/** Enlace a Movimientos con los filtros de la alerta. */
function movementsHref(link) {
    const q = new URLSearchParams({ range: 'custom', from: link.from, to: link.to });
    if (link.type) q.set('type', link.type);
    if (link.userId) q.set('userId', link.userId);
    if (link.cardId) {
        q.set('cardId', link.cardId);
        if (link.customerName) q.set('cliente', link.customerName);
    }
    return `/panel/movimientos?${q}`;
}

/** "Actividad para revisar" en Inicio (FID-25), solo para el dueño. */
export function ReviewAlerts() {
    const [state, setState] = useState({ loading: true, error: null, items: [] });
    const [busyKey, setBusyKey] = useState(null);

    useEffect(() => {
        let alive = true;
        alertsApi
            .list()
            .then((items) => alive && setState({ loading: false, error: null, items }))
            .catch((err) => alive && setState({ loading: false, error: err.message, items: [] }));
        return () => {
            alive = false;
        };
    }, []);

    const review = async (key) => {
        setBusyKey(key);
        try {
            await alertsApi.review(key);
            setState((s) => ({ ...s, items: s.items.filter((a) => a.key !== key) }));
        } catch (err) {
            setState((s) => ({ ...s, error: err.message }));
        } finally {
            setBusyKey(null);
        }
    };

    if (state.loading) return null;

    if (state.items.length === 0) {
        return (
            <div className="flex items-center gap-2.5 rounded-2xl border bg-card px-4 py-3 text-sm text-muted-foreground">
                <ShieldCheck className="size-4 shrink-0 text-success" aria-hidden />
                {state.error ?? 'Actividad para revisar: todo en orden en los últimos 30 días.'}
            </div>
        );
    }

    return (
        <section className="rounded-2xl border border-amber-300/70 bg-amber-50/60 px-5 py-4">
            <div className="flex items-center gap-2">
                <ShieldAlert className="size-5 text-amber-700" aria-hidden />
                <h2 className="font-display text-[16px] font-bold">Actividad para revisar</h2>
                <span className="rounded-full bg-amber-200/70 px-2 py-0.5 text-xs font-semibold text-amber-900">{state.items.length}</span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
                Movimientos poco comunes de los últimos 30 días. No significan fraude: revísalos y márcalos cuando estén claros.
            </p>
            {state.error && <p className="mt-2 text-sm text-destructive">{state.error}</p>}
            <ul className="mt-3 grid gap-2">
                {state.items.map((a) => {
                    const Icon = ICONS[a.kind] ?? ShieldAlert;
                    return (
                        <li key={a.key} className="flex flex-wrap items-start gap-3 rounded-xl border bg-card px-3.5 py-3 sm:flex-nowrap">
                            <Icon className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
                            <div className="min-w-0 flex-1">
                                <div className="text-sm font-semibold">{a.title}</div>
                                <div className="text-sm text-muted-foreground">{a.detail}</div>
                                <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                                    <Clock className="size-3" aria-hidden /> {dateFormat.format(new Date(a.at))}
                                </div>
                            </div>
                            <div className="flex shrink-0 gap-2">
                                <Button asChild size="sm" variant="outline">
                                    <Link href={movementsHref(a.link)}>Ver movimientos</Link>
                                </Button>
                                <Button type="button" size="sm" variant="ghost" onClick={() => review(a.key)} disabled={busyKey === a.key}>
                                    <Check aria-hidden /> Revisada
                                </Button>
                            </div>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
