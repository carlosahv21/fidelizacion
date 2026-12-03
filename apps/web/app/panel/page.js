'use client';

import Link from 'next/link';
import { Layers, Plus, ScanLine, Search, Share2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { usePanelSession } from '@/lib/session-context';
import { SoonBadge } from '@/components/ui/soon-badge';

// Accesos rápidos del mockup 1a. Con href ya funcionan; el resto se activa en su tarjeta (FID-21, FID-28).
const QUICK_ACTIONS = [
    { label: 'Escanear tarjeta', icon: ScanLine, primary: true },
    { label: 'Crear programa', icon: Plus, href: '/panel/programas' },
    { label: 'Consultar clientes', icon: Search },
];

const STEPS = [
    {
        icon: Layers,
        title: 'Crea tu programa',
        text: 'Define cuántos sellos necesita el cliente y cuál es el premio.',
    },
    {
        icon: Share2,
        title: 'Comparte tu QR',
        text: 'Tus clientes lo escanean y guardan la tarjeta en su celular en 30 segundos.',
    },
    {
        icon: ScanLine,
        title: 'Sella en cada compra',
        text: 'Desde el celular de caja, en segundos. La tarjeta se actualiza sola.',
    },
];

function QuickAction({ action }) {
    const Icon = action.icon;
    if (action.href) {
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
    return (
        <div
            aria-disabled="true"
            title="Disponible pronto"
            className={cn(
                'flex cursor-not-allowed items-center gap-2.5 rounded-xl px-[18px] py-3 text-sm',
                action.primary ? 'bg-primary font-bold text-navy' : 'border border-input bg-card font-semibold'
            )}
        >
            <Icon className="size-[18px]" strokeWidth={action.primary ? 2.2 : 2} aria-hidden />
            {action.label}
            <SoonBadge tone={action.primary ? 'navy' : 'muted'} />
        </div>
    );
}

// Inicio provisional (FID-39). Las métricas, el gráfico y la actividad llegan con FID-27.
export default function PanelHomePage() {
    const { user, merchant } = usePanelSession();
    const greetingName = merchant?.name ?? user.name;

    return (
        <div className="flex flex-col gap-[18px]">
            <div>
                <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Hola, {greetingName}</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                    Prepara tu programa de fidelización y empieza a ver cómo vuelven tus clientes.
                </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
                {QUICK_ACTIONS.map((action) => (
                    <QuickAction key={action.label} action={action} />
                ))}
            </div>

            <div className="grid items-start gap-3.5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                <section className="rounded-2xl border bg-card px-5 py-[18px]">
                    <h2 className="font-display text-[17px] font-bold">Bienvenido a Rebono</h2>
                    <p className="mt-1 text-sm text-muted-foreground">Tres pasos para tener tu tarjeta de sellos funcionando.</p>
                    <ol className="mt-4 grid gap-3">
                        {STEPS.map((step, i) => {
                            const Icon = step.icon;
                            return (
                                <li key={step.title} className="flex items-start gap-3.5 rounded-xl bg-background p-3.5">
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
                                </li>
                            );
                        })}
                    </ol>
                </section>

                <section className="relative overflow-hidden rounded-2xl bg-navy px-5 py-[18px] text-white">
                    <div className="text-[13px] font-medium text-navy-muted">Tus métricas</div>
                    <div className="mt-2 font-display text-[28px] leading-[1.1] font-extrabold text-primary">Muy pronto</div>
                    <p className="mt-2 max-w-[260px] text-xs text-navy-muted">
                        Cuando empieces a sellar verás aquí tus clientes activos, visitas, recompensas y la tasa de recurrencia.
                    </p>
                    <div aria-hidden className="absolute -top-[18px] -right-[18px] size-20 rounded-full border-[10px] border-accent opacity-60" />
                </section>
            </div>
        </div>
    );
}
