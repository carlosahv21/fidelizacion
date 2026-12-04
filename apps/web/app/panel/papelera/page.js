'use client';

import { useEffect, useState } from 'react';
import { Loader2, RotateCcw, Trash2 } from 'lucide-react';
import { ROLES, TRASH_RETENTION_DAYS, formatColombianMobile, formatShortDate } from '@rebono/shared';
import { customersApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { usePanelSession } from '@/lib/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, Pager, TableSearch, useTableParams } from '@/components/ui/data-table';
import { Select } from '@/components/ui/select';

// Tipos que pueden ir a la papelera. Hoy solo clientes; después programas, campañas…
const TABS = [{ id: 'customers', label: 'Clientes' }];

const DAY_MS = 24 * 60 * 60 * 1000;
const daysLeft = (purgeAt) => Math.max(0, Math.ceil((new Date(purgeAt).getTime() - Date.now()) / DAY_MS));
const purgeText = (purgeAt) => {
    const days = daysLeft(purgeAt);
    return days === 0 ? 'hoy' : days === 1 ? 'en 1 día' : `en ${days} días`;
};
const stampsText = (item) => (item.stampsRequired ? `${item.currentStamps} de ${item.stampsRequired}` : '—');

const MOBILE_SORTS = [
    { value: 'deleted_at:desc', label: 'Eliminado más reciente' },
    { value: 'deleted_at:asc', label: 'Se borra primero' },
    { value: 'name:asc', label: 'Nombre (A–Z)' },
    { value: 'stamps:desc', label: 'Más sellos' },
];

function PurgeBadge({ purgeAt }) {
    return <span className={cn('whitespace-nowrap', daysLeft(purgeAt) <= 3 && 'font-semibold text-destructive')}>{purgeText(purgeAt)}</span>;
}

function CustomersTrash({ onNotice }) {
    const { query, setQuery, params, update, toggleSort, setPage, setPageSize } = useTableParams({
        storageKey: 'rebono.trash.pageSize',
        defaults: { sort: 'deleted_at', dir: 'desc' },
    });
    const [state, setState] = useState({ loading: true, error: null, items: [], total: 0, firstLoad: true });
    const [reloadKey, setReloadKey] = useState(0);
    const [busyId, setBusyId] = useState(null);
    const [purgeTarget, setPurgeTarget] = useState(null);

    useEffect(() => {
        let alive = true;
        setState((s) => ({ ...s, loading: true, error: null }));
        customersApi
            .trash(params)
            .then((data) => alive && setState({ loading: false, error: null, items: data.items, total: data.total, firstLoad: false }))
            .catch((err) => alive && setState((s) => ({ ...s, loading: false, error: err.message, firstLoad: false })));
        return () => {
            alive = false;
        };
    }, [params, reloadKey]);

    const reload = () => setReloadKey((k) => k + 1);

    const restore = async (item) => {
        setBusyId(item.id);
        try {
            const { walletSync } = await customersApi.restore(item.id);
            onNotice(
                walletSync === 'failed'
                    ? { type: 'warning', text: `${item.name} volvió a tus clientes, pero no se pudo reactivar su tarjeta en Google Wallet.` }
                    : { type: 'success', text: `${item.name} volvió a tus clientes con sus sellos.` }
            );
            reload();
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
            reload();
        } catch (err) {
            setPurgeTarget(null);
            onNotice({ type: 'error', text: err.message });
        } finally {
            setBusyId(null);
        }
    };

    const actions = (item) => (
        <div className="flex justify-end gap-1.5">
            <Button type="button" variant="outline" size="sm" onClick={() => restore(item)} disabled={busyId === item.id}>
                {busyId === item.id && !purgeTarget ? <Loader2 className="animate-spin" aria-hidden /> : <RotateCcw aria-hidden />}
                Restaurar
            </Button>
            <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPurgeTarget(item)}
                disabled={busyId === item.id}
                aria-label={`Eliminar definitivamente a ${item.name}`}
                title="Eliminar definitivamente"
            >
                <Trash2 aria-hidden />
            </Button>
        </div>
    );

    const columns = [
        { id: 'name', label: 'Nombre', sort: 'name', firstDir: 'asc', className: 'max-w-[200px] truncate font-semibold', cell: (i) => i.name },
        { id: 'phone', label: 'Celular', className: 'whitespace-nowrap text-muted-foreground', cell: (i) => formatColombianMobile(i.phone) },
        { id: 'stamps', label: 'Sellos', sort: 'stamps', align: 'right', className: 'font-semibold whitespace-nowrap', cell: stampsText },
        { id: 'deleted_at', label: 'Eliminado', sort: 'deleted_at', className: 'whitespace-nowrap text-muted-foreground', cell: (i) => formatShortDate(i.deletedAt) },
        { id: 'deleted_by', label: 'Por', className: 'max-w-[140px] truncate text-muted-foreground', cell: (i) => i.deletedBy ?? '—' },
        { id: 'purge', label: 'Se borra', className: 'text-muted-foreground', cell: (i) => <PurgeBadge purgeAt={i.purgeAt} /> },
        { id: 'actions', label: '', align: 'right', cell: actions },
    ];

    const mobileRow = (i) => (
        <div className="grid gap-2">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5">
                <span className="truncate font-semibold">{i.name}</span>
                <span className="text-right text-sm font-semibold">{stampsText(i)}</span>
                <span className="text-sm text-muted-foreground">{formatColombianMobile(i.phone)}</span>
                <span className="text-right text-xs text-muted-foreground">
                    Se borra <PurgeBadge purgeAt={i.purgeAt} />
                </span>
            </div>
            <div className="text-xs text-muted-foreground">
                Eliminado el {formatShortDate(i.deletedAt)}
                {i.deletedBy ? ` por ${i.deletedBy}` : ''}
            </div>
            {actions(i)}
        </div>
    );

    if (state.firstLoad) {
        return (
            <div className="flex items-center gap-2 p-6 text-muted-foreground">
                <Loader2 className="size-5 animate-spin text-accent" aria-hidden /> Cargando papelera…
            </div>
        );
    }

    const emptyText = params.q ? 'Ningún cliente de la papelera coincide con la búsqueda.' : 'La papelera está vacía.';

    return (
        <>
            {state.error && <Alert variant="destructive" className="m-3">{state.error}</Alert>}
            <div className="grid gap-3 border-b p-3">
                <TableSearch value={query} onChange={setQuery} placeholder="Buscar por nombre o celular" loading={state.loading} />
                <div className="md:hidden">
                    <Select
                        aria-label="Ordenar por"
                        value={`${params.sort}:${params.dir}`}
                        onChange={(e) => {
                            const [sort, dir] = e.target.value.split(':');
                            update({ sort, dir });
                        }}
                        className="h-9 py-1"
                    >
                        {!MOBILE_SORTS.some((o) => o.value === `${params.sort}:${params.dir}`) && (
                            <option value={`${params.sort}:${params.dir}`}>Orden de la tabla</option>
                        )}
                        {MOBILE_SORTS.map((o) => (
                            <option key={o.value} value={o.value}>
                                {o.label}
                            </option>
                        ))}
                    </Select>
                </div>
            </div>

            <DataTable
                columns={columns}
                rows={state.items}
                sort={params.sort}
                dir={params.dir}
                onSort={toggleSort}
                loading={state.loading}
                emptyText={emptyText}
                renderMobileRow={mobileRow}
            />

            {state.total > 0 && (
                <Pager page={params.page} pageSize={params.pageSize} total={state.total} onPage={setPage} onPageSize={setPageSize} loading={state.loading} />
            )}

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
        <div className="flex flex-col gap-[18px]">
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
