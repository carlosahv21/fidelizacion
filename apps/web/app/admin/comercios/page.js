'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { formatRelativeDays } from '@rebono/shared';
import { adminApi } from '@/lib/api';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { DataTable, Pager, TableSearch, useTableParams } from '@/components/ui/data-table';
import { PageHeader, StatusBadge, formatDate, formatNumber } from '@/components/admin/admin-ui';
import { CreateMerchantDialog } from '@/components/admin/create-merchant-dialog';

const ownerCell = (m) =>
    m.owner ? (
        <div className="min-w-0">
            <div className="truncate font-medium">{m.owner.name}</div>
            <div className="truncate text-xs text-muted-foreground">{m.owner.email}</div>
            {m.owner.phone && <div className="text-xs text-muted-foreground">{m.owner.phone}</div>}
        </div>
    ) : (
        <span className="text-muted-foreground">Sin dueño</span>
    );

const lastActivity = (m) => (m.lastActivityAt ? formatRelativeDays(m.lastActivityAt) : 'Nunca');

const COLUMNS = [
    {
        id: 'name',
        label: 'Comercio',
        cell: (m) => (
            <div className="flex flex-col items-start gap-1">
                <span className="font-semibold">{m.name}</span>
                <StatusBadge status={m.status} />
            </div>
        ),
    },
    { id: 'owner', label: 'Dueño', cell: ownerCell },
    { id: 'created', label: 'Registro', cell: (m) => formatDate(m.createdAt) },
    { id: 'customers', label: 'Clientes', align: 'right', cell: (m) => formatNumber(m.customers) },
    { id: 'wallet', label: 'En Wallet', align: 'right', cell: (m) => formatNumber(m.walletCards) },
    { id: 'stamps', label: 'Sellos 30 días', align: 'right', cell: (m) => formatNumber(m.stamps30d) },
    { id: 'last', label: 'Último movimiento', cell: lastActivity },
];

const mobileRow = (m) => (
    <div className="grid gap-1">
        <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">{m.name}</span>
            <StatusBadge status={m.status} />
        </div>
        <div className="text-xs text-muted-foreground">{m.owner ? `${m.owner.name} · ${m.owner.email}` : 'Sin dueño'}</div>
        <div className="text-xs text-muted-foreground">
            {formatNumber(m.customers)} clientes · {formatNumber(m.stamps30d)} sellos en 30 días · último movimiento {lastActivity(m).toLowerCase()}
        </div>
    </div>
);

// Comercios (FID-35).
export default function AdminMerchantsPage() {
    const router = useRouter();
    const { query, setQuery, params, update, setPage, setPageSize } = useTableParams({
        storageKey: 'rebono:admin-merchants-page-size',
        defaults: { status: '' },
    });
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [creating, setCreating] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let alive = true;
        setLoading(true);
        adminApi
            .merchants({ search: params.q, status: params.status, page: params.page, pageSize: params.pageSize })
            .then((d) => alive && (setData(d), setError(null)))
            .catch((err) => alive && setError(err.message))
            .finally(() => alive && setLoading(false));
        return () => {
            alive = false;
        };
    }, [params, reloadKey]);

    return (
        <div className="flex flex-col gap-[18px]">
            <PageHeader
                title="Comercios"
                description="Todos los comercios registrados en Rebono."
                actions={
                    <Button variant="navy" onClick={() => setCreating(true)}>
                        <Plus aria-hidden /> Crear comercio
                    </Button>
                }
            />

            {error && <Alert variant="destructive">{error}</Alert>}

            <section className="overflow-hidden rounded-2xl border bg-card">
                <div className="grid gap-3 border-b p-3 sm:grid-cols-[1fr_200px]">
                    <TableSearch value={query} onChange={setQuery} placeholder="Buscar por comercio, dueño o correo" loading={loading && Boolean(query)} />
                    <Select aria-label="Estado" value={params.status} onChange={(e) => update({ status: e.target.value })}>
                        <option value="">Todos los estados</option>
                        <option value="active">Activos</option>
                        <option value="suspended">Suspendidos</option>
                    </Select>
                </div>
                {data && (
                    <>
                        <DataTable
                            columns={COLUMNS}
                            rows={data.items}
                            loading={loading}
                            onRowClick={(m) => router.push(`/admin/comercios/${m.id}`)}
                            renderMobileRow={mobileRow}
                            emptyText={params.q || params.status ? 'Ningún comercio coincide con la búsqueda.' : 'Aún no hay comercios.'}
                        />
                        <Pager
                            page={data.page}
                            pageSize={data.pageSize}
                            total={data.total}
                            onPage={setPage}
                            onPageSize={setPageSize}
                            loading={loading}
                        />
                    </>
                )}
            </section>

            <CreateMerchantDialog open={creating} onOpenChange={setCreating} onCreated={() => setReloadKey((k) => k + 1)} />
        </div>
    );
}
