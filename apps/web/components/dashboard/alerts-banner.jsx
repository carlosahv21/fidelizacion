'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ShieldAlert } from 'lucide-react';
import { alertsApi } from '@/lib/api';
import { Button } from '@/components/ui/button';

/** Aviso en Inicio cuando hay actividad pendiente de revisar (FID-25). Solo dueño. */
export function AlertsBanner() {
    const [pending, setPending] = useState(0);

    useEffect(() => {
        let alive = true;
        alertsApi
            .count()
            .then((data) => alive && setPending(data.pending))
            .catch(() => {});
        return () => {
            alive = false;
        };
    }, []);

    if (pending === 0) return null;

    return (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-300/70 bg-amber-50 px-4 py-3">
            <ShieldAlert className="size-5 shrink-0 text-amber-700" aria-hidden />
            <div className="min-w-0 flex-1 text-sm">
                <span className="font-semibold">
                    {pending === 1 ? 'Hay 1 movimiento para revisar' : `Hay ${pending} movimientos para revisar`}
                </span>
                <span className="text-muted-foreground"> · Actividad poco común de los últimos 30 días.</span>
            </div>
            <Button asChild size="sm">
                <Link href="/panel/actividad">
                    Revisar <ArrowRight aria-hidden />
                </Link>
            </Button>
        </div>
    );
}
