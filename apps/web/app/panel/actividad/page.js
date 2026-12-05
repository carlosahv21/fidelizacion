'use client';

import { ROLES } from '@rebono/shared';
import { usePanelSession } from '@/lib/session-context';
import { Alert } from '@/components/ui/alert';
import { ReviewAlerts } from '@/components/dashboard/review-alerts';

// Reglas que se revisan al abrir esta página; además, cada 10 min se avisan las nuevas en la campana (FID-48).
const RULES = [
    ['Una tarjeta', [
        'Recibe 3 o más sellos en menos de una hora.',
        'Recibe sellos en 2 o más momentos del mismo día (separados 30 minutos o más).',
        'Se completa en menos de 3 días.',
        'Se completa y se canjea el mismo día.',
        'Recibe el máximo de sellos del día 2 o más días seguidos (programas por compra).',
        'Canjea 2 premios en menos de 7 días.',
        'Un cliente nuevo recibe 3 o más sellos el día que se registró.',
    ]],
    ['Una persona del equipo (dueño incluido)', [
        'Da en una hora tantos sellos como pide una tarjeta completa.',
        'Da el doble de sellos de lo normal en un día (al menos 10).',
        'Sella fuera del horario de Configuración (sin horario: de 6 a. m. a 10 p. m.).',
        'Le da sellos al mismo cliente 4 o más veces en una semana.',
        'Le deshacen más de 3 sellos en un día.',
        'Entrega un premio después de dar el 80 % o más de esos sellos.',
        'Registra 5 o más clientes en una hora.',
        'Da 5 o más sellos en el día buscando al cliente, sin escanear su QR, y son más de la mitad de sus sellos.',
        'Se sella o canjea su propia tarjeta (según el celular de Equipo).',
    ]],
    ['Tarjetas de cartón', [
        'Una migración deja la tarjeta con el premio listo (cartón lleno).',
        'Una persona pasa más de 10 tarjetas de cartón en un día.',
    ]],
    ['Registros por QR', [
        'Varios registros con celulares casi seguidos.',
        '10 o más registros en una hora.',
    ]],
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
                    <div className="mt-3 grid gap-3 text-sm">
                        {RULES.map(([title, items]) => (
                            <div key={title}>
                                <div className="font-semibold">{title}</div>
                                <ul className="mt-1 grid list-disc gap-1 pl-4 text-muted-foreground">
                                    {items.map((text) => (
                                        <li key={text}>{text}</li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>
                </section>
            </div>
        </div>
    );
}
