'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Layers, Loader2, ScanLine, Search, Share2 } from 'lucide-react';
import { ROLES } from '@rebono/shared';
import { dashboardApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { usePanelSession } from '@/lib/session-context';
import { Alert } from '@/components/ui/alert';
import { DashboardView } from '@/components/dashboard/dashboard-view';
import { AlertsBanner } from '@/components/dashboard/alerts-banner';
import { WalletSyncBanner } from '@/components/wallet/wallet-sync-banner';

// Accesos rápidos (FID-27).
const QUICK_ACTIONS = [
    { label: 'Escanear tarjeta', icon: ScanLine, primary: true, href: '/panel/escaner' },
    { label: 'Consultar clientes', icon: Search, href: '/panel/clientes' },
];

const STEPS = [
    {
        icon: Layers,
        href: '/panel/programas',
        title: 'Crea tu programa',
        text: 'Define cuántos sellos necesita el cliente y cuál es el premio.',
    },
    {
        icon: Share2,
        href: '/panel/material',
        title: 'Comparte tu QR',
        text: 'Tus clientes lo escanean y guardan la tarjeta en su celular en 30 segundos.',
    },
    {
        icon: ScanLine,
        href: '/panel/escaner',
        title: 'Sella en cada compra',
        text: 'Desde el celular de caja, en segundos. La tarjeta se actualiza sola.',
    },
];

function QuickAction({ action }) {
    const Icon = action.icon;
    return (
        <Link
            href={action.href}
            className={cn(
                'flex items-center gap-2.5 rounded-xl px-[18px] py-3 text-sm transition',
                action.primary ? 'bg-primary font-bold text-navy hover:brightness-95' : 'border border-input bg-card font-semibold hover:bg-muted'
            )}
        >
            <Icon className="size-[18px]" strokeWidth={action.primary ? 2.2 : 2} aria-hidden />
            {action.label}
        </Link>
    );
}

/** Comercio sin clientes todavía: los tres pasos para empezar. */
function Welcome() {
    return (
        <section className="rounded-2xl border bg-card px-5 py-[18px] lg:max-w-[720px]">
            <h2 className="font-display text-[17px] font-bold">Bienvenido a Rebono</h2>
            <p className="mt-1 text-sm text-muted-foreground">Tres pasos para tener tu tarjeta de sellos funcionando. Cuando llegue tu primer cliente, aquí verás tus métricas.</p>
            <ol className="mt-4 grid gap-3">
                {STEPS.map((step, i) => {
                    const Icon = step.icon;
                    return (
                        <li key={step.title}>
                            <Link href={step.href} className="flex items-start gap-3.5 rounded-xl bg-background p-3.5 transition hover:bg-muted">
                                <div className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-primary font-display text-sm font-extrabold text-navy">
                                    {i + 1}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2 text-[14.5px] font-semibold">
                                        <Icon className="size-4 text-accent" aria-hidden />
                                        {step.title}
                                    </div>
                                    <p className="mt-0.5 text-[13px] text-muted-foreground">{step.text}</p>
                                </div>
                            </Link>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
}

const RANGE_KEY = 'rebono.dashboard.range';
const RANGES = ['today', '7d', '30d', 'month'];

// Inicio = dashboard del comercio (FID-27). El dueño elige el periodo; el empleado ve hoy.
export default function PanelHomePage() {
    const { user, merchant } = usePanelSession();
    const isOwner = user.role === ROLES.OWNER;
    const greetingName = merchant?.name ?? user.name;
    const [range, setRange] = useState('7d');
    const [state, setState] = useState({ loading: true, error: null, data: null });

    // Periodo recordado en este navegador.
    useEffect(() => {
        try {
            const saved = window.localStorage.getItem(RANGE_KEY);
            if (RANGES.includes(saved)) setRange(saved);
        } catch {
            // Sin almacenamiento: 7 días.
        }
    }, []);

    const changeRange = (next) => {
        setRange(next);
        try {
            window.localStorage.setItem(RANGE_KEY, next);
        } catch {
            // Solo dura esta visita.
        }
    };

    useEffect(() => {
        let alive = true;
        setState((s) => ({ ...s, loading: true, error: null }));
        dashboardApi
            .get(isOwner ? range : 'today')
            .then((data) => alive && setState({ loading: false, error: null, data }))
            .catch((err) => alive && setState((s) => ({ ...s, loading: false, error: err.message })));
        return () => {
            alive = false;
        };
    }, [range, isOwner]);

    const { data } = state;

    return (
        <div className="flex flex-col gap-[18px]">
            <div>
                <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Hola, {greetingName}</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                    {data && !data.hasCustomers
                        ? 'Prepara tu programa de fidelización y empieza a ver cómo vuelven tus clientes.'
                        : isOwner
                          ? 'Así va tu negocio.'
                          : 'Así va el día.'}
                </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
                {QUICK_ACTIONS.map((action) => (
                    <QuickAction key={action.label} action={action} />
                ))}
            </div>

            {state.error && <Alert variant="destructive">{state.error}</Alert>}

            {!data ? (
                state.loading && (
                    <div className="flex items-center gap-2 py-6 text-muted-foreground">
                        <Loader2 className="size-5 animate-spin text-accent" aria-hidden /> Cargando tus números…
                    </div>
                )
            ) : !data.hasCustomers ? (
                isOwner ? (
                    <Welcome />
                ) : (
                    <Alert className="max-w-lg">Aún no hay clientes. Cuando el negocio registre el primero, aquí verás cómo va el día.</Alert>
                )
            ) : (
                <>
                    {isOwner && <WalletSyncBanner />}
                    {isOwner && <AlertsBanner />}
                    <DashboardView data={data} isOwner={isOwner} range={range} onRangeChange={changeRange} loading={state.loading} />
                </>
            )}
        </div>
    );
}
