'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, RotateCcw, Trash2 } from 'lucide-react';
import { ROLES, TRASH_RETENTION_DAYS, formatColombianMobile, formatShortDate } from '@rebono/shared';
import { customersApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { usePanelSession } from '@/lib/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

// Tipos que pueden ir a la papelera. Hoy solo clientes; después programas, campañas…
const TABS = [{ id: 'customers', label: 'Clientes' }];

const DAY_MS = 24 * 60 * 60 * 1000;
const daysLeft = (purgeAt) => Math.max(0, Math.ceil((new Date(purgeAt).getTime() - Date.now()) / DAY_MS));
const purgeText = (purgeAt) => {
    const days = daysLeft(purgeAt);
    return days === 0 ? 'hoy' : days === 1 ? 'en 1 día' : `en ${days} días`;
};

function CustomersTrash({ onNotice }) {
    const [state, setState] = useState({ loading: true, error: null, items: [] });
    const [busyId, setBusyId] = useState(null);
    const [purgeTarget, setPurgeTarget] = useState(null);

    const load = useCallback(
        () =>
            customersApi
                .trash()
                .then((items) => setState({ loading: false, error: null, items }))
                .catch((err) => setState({ loading: false, error: err.message, items: [] })),
        []
    );

    useEffect(() => {
        load();
    }, [load]);

    const restore = async (item) => {
        setBusyId(item.id);
        try {
            const { walletSync } = await customersApi.restore(item.id);
            onNotice(
                walletSync === 'failed'
                    ? { type: 'warning', text: `${item.name} volvió a tus clientes, pero no se pudo reactivar su tarjeta en Google Wallet.` }
                    : { type: 'success', text: `${item.name} volvió a tus clientes con sus sellos.` }
            );
            await load();
        } catch (err) {
            onNotice({ type: 'error', text: err.message });
        } finally {
            setBusyId(null);
        }
    };

    const purge = async () => {
        const item = purgeTarget;
        setBusyId(item.id);
        try {
            await customersApi.purge(item.id);
            onNotice({ type: 'success', text: `Los datos de ${item.name} se borraron definitivamente.` });
            setPurgeTarget(null);
            await load();
        } catch (err) {
            setPurgeTarget(null);
            onNotice({ type: 'error', text: err.message });
        } finally {
            setBusyId(null);
        }
    };

    if (state.loading) {
        return (
            <div className="flex items-center gap-2 p-6 text-muted-foreground">
                <Loader2 className="size-5 animate-spin text-accent" aria-hidden /> Cargando papelera…
            </div>
        );
    }
    if (state.error) return <Alert variant="destructive" className="m-4">{state.error}</Alert>;
    if (state.items.length === 0) {
        return (
            <div className="grid justify-items-center gap-2 px-4 py-12 text-center text-sm text-muted-foreground">
                <Trash2 className="size-8 opacity-40" aria-hidden />
                La papelera está vacía.
            </div>
        );
    }

    return (
        <>
            <ul className="divide-y">
                {state.items.map((item) => (
                    <li key={item.id} className="grid gap-3 px-4 py-3.5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-x-2">
                                <span className="font-semibold">{item.name}</span>
                                <span className="text-sm text-muted-foreground">{formatColombianMobile(item.phone)}</span>
                                {item.stampsRequired && (
                                    <span className="text-sm text-muted-foreground">
                                        · {item.currentStamps} de {item.stampsRequired} sellos
                                    </span>
                                )}
                            </div>
                            <div className="mt-0.5 text-xs text-muted-foreground">
                                Eliminado el {formatShortDate(item.deletedAt)}
                                {item.deletedBy ? ` por ${item.deletedBy}` : ''} ·{' '}
                                <span className={cn(daysLeft(item.purgeAt) <= 3 && 'font-semibold text-destructive')}>
                                    se borra definitivamente {purgeText(item.purgeAt)}
                                </span>
                            </div>
                        </div>
                        <div className="flex gap-2">
                            <Button type="button" variant="outline" size="sm" onClick={() => restore(item)} disabled={busyId === item.id}>
                                {busyId === item.id && !purgeTarget ? <Loader2 className="animate-spin" aria-hidden /> : <RotateCcw aria-hidden />}
                                Restaurar
                            </Button>
                            <Button type="button" variant="ghost" size="sm" onClick={() => setPurgeTarget(item)} disabled={busyId === item.id}>
                                <Trash2 aria-hidden /> Eliminar definitivamente
                            </Button>
                        </div>
                    </li>
                ))}
            </ul>

            <ConfirmDialog
                open={Boolean(purgeTarget)}
                onOpenChange={(open) => !open && setPurgeTarget(null)}
                title="¿Eliminar definitivamente?"
                description={
                    purgeTarget
                        ? `Se borran el nombre, el celular y el cumpleaños de ${purgeTarget.name}, y su tarjeta queda anónima en Google Wallet. Sus sellos siguen contando en tus estadísticas sin datos personales. No se puede deshacer.`
                        : ''
                }
                confirmLabel="Eliminar definitivamente"
                onConfirm={purge}
                busy={Boolean(busyId)}
            />
        </>
    );
}

// Papelera (FID-28): lo eliminado se puede restaurar durante unos días. Solo el dueño.
export default function TrashPage() {
    const { user } = usePanelSession();
    const [tab, setTab] = useState('customers');
    const [notice, setNotice] = useState(null);

    if (user.role !== ROLES.OWNER) {
        return <Alert className="max-w-lg">Solo el dueño del comercio puede ver la papelera.</Alert>;
    }

    return (
        <div className="flex max-w-4xl flex-col gap-[18px]">
            <div>
                <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Papelera</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                    Lo que elimines se queda aquí {TRASH_RETENTION_DAYS} días por si necesitas restaurarlo. Después se borra definitivamente.
                </p>
            </div>

            {notice && (
                <Alert
                    variant={notice.type === 'error' ? 'destructive' : 'default'}
                    className={cn(
                        notice.type === 'success' && 'border-success/30 bg-success/5 text-success',
                        notice.type === 'warning' && 'border-amber-300 bg-amber-50 text-amber-900'
                    )}
                >
                    {notice.text}
                </Alert>
            )}

            <Card className="gap-0 overflow-hidden py-0">
                <div role="tablist" className="flex gap-1 border-b px-3 pt-2">
                    {TABS.map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            role="tab"
                            aria-selected={tab === t.id}
                            onClick={() => setTab(t.id)}
                            className={cn(
                                '-mb-px border-b-2 px-3 py-2 text-sm font-medium transition',
                                tab === t.id ? 'border-navy text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
                            )}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
                {tab === 'customers' && <CustomersTrash onNotice={setNotice} />}
            </Card>
        </div>
    );
}
