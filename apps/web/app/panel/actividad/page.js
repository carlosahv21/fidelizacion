'use client';

import { ROLES } from '@rebono/shared';
import { usePanelSession } from '@/lib/session-context';
import { Alert } from '@/components/ui/alert';
import { ReviewAlerts } from '@/components/dashboard/review-alerts';

// Reglas que se revisan cada vez que se abre esta página (no hay proceso programado).
const RULES = [
    ['Tarjeta completada muy rápido', 'un cliente junta todos los sellos de su tarjeta en menos de 3 días.'],
    ['Muchos sellos deshechos', 'a un empleado le deshacen más de 3 sellos en un mismo día.'],
    ['Muchos sellos en una hora', 'un empleado da en una hora más sellos que dos tarjetas completas.'],
    ['Premio entregado por quien dio los sellos', 'un empleado entrega un premio después de dar el 80 % o más de esos sellos, mientras otra persona del equipo también sellaba.'],
    ['Movimiento en la propia tarjeta', 'el dueño se sella o canjea su propia tarjeta (según el celular registrado en Equipo).'],
];

// Actividad para revisar (FID-25): alertas de posible mal uso. Solo el dueño.
export default function ActivityPage() {
    const { user } = usePanelSession();

    if (user.role !== ROLES.OWNER) {
        return <Alert className="max-w-lg">Solo el dueño del comercio puede ver la actividad para revisar.</Alert>;
    }

    return (
        <div className="flex flex-col gap-[18px]">
            <div>
                <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Actividad para revisar</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                    Movimientos poco comunes de los últimos 30 días. No significan fraude: revísalos y anota qué pasó.
                </p>
            </div>

            <div className="grid items-start gap-3.5 lg:grid-cols-[1fr_320px]">
                <ReviewAlerts />
                <section className="rounded-2xl border bg-card px-5 py-4">
                    <h2 className="font-display text-[15px] font-bold">Qué se revisa</h2>
                    <p className="mt-1 text-xs text-muted-foreground">Se calcula cada vez que abres esta página, con los movimientos que no se deshicieron.</p>
                    <ul className="mt-3 grid gap-2.5 text-sm">
                        {RULES.map(([title, text]) => (
                            <li key={title}>
                                <span className="font-semibold">{title}:</span> <span className="text-muted-foreground">{text}</span>
                            </li>
                        ))}
                    </ul>
                </section>
            </div>
        </div>
    );
}
