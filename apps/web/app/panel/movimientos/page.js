'use client';

import { useEffect, useState } from 'react';
import { Download, Loader2, X } from 'lucide-react';
import { ROLES, TRANSACTION_TYPE_LABELS } from '@rebono/shared';
import { teamApi, transactionsApi } from '@/lib/api';
import { usePanelSession } from '@/lib/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, Pager, useTableParams } from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { transactionColumns, transactionMobileRow } from '@/components/transactions/transaction-columns';

const COLUMNS = transactionColumns({ withCustomer: true });

const RANGES = [
    { value: 'today', label: 'Hoy' },
    { value: '7d', label: 'Últimos 7 días' },
    { value: '30d', label: 'Últimos 30 días' },
    { value: 'all', label: 'Todo' },
    { value: 'custom', label: 'Rango de fechas' },
];

const TYPES = ['stamp', 'redemption', 'expiration', 'migration', 'adjustment'];

/** Solo los filtros que van al servidor (sin página ni orden). */
const filtersOf = (p) => ({
    range: p.range,
    from: p.range === 'custom' ? p.from : undefined,
    to: p.range === 'custom' ? p.to : undefined,
    type: p.type,
    userId: p.userId,
    cardId: p.cardId,
});

function Filters({ params, update, members }) {
    return (
        <div className="grid gap-3 border-b p-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select aria-label="Periodo" value={params.range} onChange={(e) => update({ range: e.target.value })} className="h-9 py-1">
                {RANGES.map((r) => (
                    <option key={r.value} value={r.value}>
                        {r.label}
                    </option>
                ))}
            </Select>
            <Select aria-label="Tipo" value={params.type} onChange={(e) => update({ type: e.target.value })} className="h-9 py-1">
                <option value="">Todos los tipos</option>
                {TYPES.map((t) => (
                    <option key={t} value={t}>
                        {TRANSACTION_TYPE_LABELS[t]}
                    </option>
                ))}
            </Select>
            <Select aria-label="Quién" value={params.userId} onChange={(e) => update({ userId: e.target.value })} className="h-9 py-1">
                <option value="">Todo el equipo</option>
                {members.map((m) => (
                    <option key={m.id} value={m.id}>
                        {m.name}
                        {m.isActive === false ? ' (inactivo)' : ''}
                    </option>
                ))}
                <option value="system">Sistema</option>
            </Select>
            {params.range === 'custom' && (
                <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-1">
                    <Input type="date" aria-label="Desde" value={params.from} max={params.to || undefined} onChange={(e) => update({ from: e.target.value })} className="h-9 py-1" />
                    <span className="text-sm text-muted-foreground">a</span>
                    <Input type="date" aria-label="Hasta" value={params.to} min={params.from || undefined} onChange={(e) => update({ to: e.target.value })} className="h-9 py-1" />
                </div>
            )}
        </div>
    );
}

function TransactionsTable() {
    const { params, update, toggleSort, setPage, setPageSize } = useTableParams({
        storageKey: 'rebono.transactions.pageSize',
        defaults: { sort: 'created_at', dir: 'desc', range: '7d', type: '', userId: '', from: '', to: '', cardId: '', cardLabel: '' },
    });
    const [members, setMembers] = useState([]);
    const [state, setState] = useState({ loading: true, error: null, items: [], total: 0, firstLoad: true });
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState(null);

    useEffect(() => {
        teamApi.list().then(setMembers).catch(() => setMembers([]));
    }, []);

    // Enlaces del dashboard (FID-27): ?type=redemption&range=custom&from=…&to=…
    useEffect(() => {
        const url = new URLSearchParams(window.location.search);
        const changes = {};
        if (TYPES.includes(url.get('type'))) changes.type = url.get('type');
        if (RANGES.some((r) => r.value === url.get('range'))) changes.range = url.get('range');
        const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '');
        if (isDate(url.get('from'))) changes.from = url.get('from');
        if (isDate(url.get('to'))) changes.to = url.get('to');
        // Enlaces de "Actividad para revisar" (FID-25): una persona o una tarjeta.
        if (/^[0-9a-f-]{36}$/i.test(url.get('userId') ?? '')) changes.userId = url.get('userId');
        if (/^[0-9a-f-]{36}$/i.test(url.get('cardId') ?? '')) {
            changes.cardId = url.get('cardId');
            changes.cardLabel = url.get('cliente') ?? 'un cliente';
        }
        if (Object.keys(changes).length) update(changes);
    }, [update]);

    useEffect(() => {
        let alive = true;
        setState((s) => ({ ...s, loading: true, error: null }));
        transactionsApi
            .list({ ...filtersOf(params), sort: params.sort, dir: params.dir, page: params.page, pageSize: params.pageSize })
            .then((data) => alive && setState({ loading: false, error: null, items: data.items, total: data.total, firstLoad: false }))
            .catch((err) => alive && setState((s) => ({ ...s, loading: false, error: err.message, firstLoad: false })));
        return () => {
            alive = false;
        };
    }, [params]);

    const exportCsv = async () => {
        setExporting(true);
        setExportError(null);
        try {
            await transactionsApi.exportCsv(filtersOf(params), `movimientos-${new Date().toLocaleDateString('sv-SE')}.csv`);
        } catch (err) {
            setExportError(err.message);
        } finally {
            setExporting(false);
        }
    };

    const filtered = params.range !== 'all' || params.type || params.userId || params.cardId;

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Movimientos</h1>
                    <p className="mt-1.5 text-sm text-muted-foreground">Cada sello, canje y vencimiento: quién lo hizo, cuándo y desde dónde.</p>
                </div>
                <Button type="button" variant="outline" onClick={exportCsv} disabled={exporting || state.total === 0}>
                    {exporting ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}
                    Exportar CSV
                </Button>
            </div>

            {exportError && <Alert variant="destructive">{exportError}</Alert>}

            <Card className="gap-0 overflow-hidden py-0">
                <Filters params={params} update={update} members={members} />
                {params.cardId && (
                    <div className="flex items-center gap-2 border-b px-3 py-2 text-sm">
                        <span className="text-muted-foreground">Solo la tarjeta de</span>
                        <span className="font-semibold">{params.cardLabel}</span>
                        <button
                            type="button"
                            onClick={() => update({ cardId: '', cardLabel: '' })}
                            className="ml-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs hover:bg-muted"
                        >
                            <X className="size-3" aria-hidden /> Quitar
                        </button>
                    </div>
                )}
                {state.error && <Alert variant="destructive" className="m-3">{state.error}</Alert>}
                {state.firstLoad ? (
                    <div className="flex items-center gap-2 p-6 text-muted-foreground">
                        <Loader2 className="size-5 animate-spin text-accent" aria-hidden /> Cargando movimientos…
                    </div>
                ) : (
                    <>
                        <DataTable
                            columns={COLUMNS}
                            rows={state.items}
                            sort={params.sort}
                            dir={params.dir}
                            onSort={toggleSort}
                            loading={state.loading}
                            emptyText={filtered ? 'No hay movimientos con estos filtros.' : 'Aún no hay movimientos.'}
                            renderMobileRow={(t) => transactionMobileRow(t, { withCustomer: true })}
                        />
                        {state.total > 0 && (
                            <Pager page={params.page} pageSize={params.pageSize} total={state.total} onPage={setPage} onPageSize={setPageSize} loading={state.loading} />
                        )}
                    </>
                )}
            </Card>
        </>
    );
}

// Movimientos (FID-24): auditoría de todo el comercio. Solo el dueño.
export default function TransactionsPage() {
    const { user } = usePanelSession();

    if (user.role !== ROLES.OWNER) {
        return <Alert className="max-w-lg">Solo el dueño del comercio puede ver los movimientos de todo el comercio.</Alert>;
    }

    return (
        <div className="flex flex-col gap-[18px]">
            <TransactionsTable />
        </div>
    );
}
