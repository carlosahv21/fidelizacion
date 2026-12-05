'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { ADMIN_ACTION_LABELS } from '@rebono/shared';
import { adminApi } from '@/lib/api';
import { Alert } from '@/components/ui/alert';
import { Select } from '@/components/ui/select';
import { Pager, useTableParams } from '@/components/ui/data-table';
import { PageHeader, formatDateTime } from '@/components/admin/admin-ui';

/** Texto del detalle según la acción. Nunca incluye contraseñas (no se guardan). */
function detailText(a) {
    const d = a.detail ?? {};
    switch (a.action) {
        case 'merchant_suspended':
        case 'merchant_reactivated':
            return d.reason ? `Motivo: ${d.reason}` : null;
        case 'owner_password_reset':
            return d.ownerEmail ? `Dueño: ${d.ownerName} (${d.ownerEmail})` : null;
        case 'merchant_created':
            return d.ownerEmail ? `Dueño: ${d.ownerName} (${d.ownerEmail})` : null;
        case 'wallet_retry':
            return `Se actualizaron ${d.ok ?? 0} de ${d.attempted ?? 0} tarjetas`;
        case 'notice_created':
            return `"${d.title}" · ${d.toAll ? 'todos los comercios' : 'un comercio'} · ${d.audience === 'owner' ? 'solo el dueño' : 'todo el equipo'}`;
        case 'notice_deleted':
            return d.title ? `"${d.title}"` : null;
        default:
            return null;
    }
}

// Registro de acciones del superadmin (FID-35).
export default function AdminAuditPage() {
    const { params, update, setPage, setPageSize } = useTableParams({ storageKey: 'rebono:admin-audit-page-size', defaults: { action: '' } });
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        let alive = true;
        setLoading(true);
        adminApi
            .actions({ action: params.action, page: params.page, pageSize: params.pageSize })
            .then((d) => alive && (setData(d), setError(null)))
            .catch((err) => alive && setError(err.message))
            .finally(() => alive && setLoading(false));
        return () => {
            alive = false;
        };
    }, [params]);

    return (
        <div className="flex flex-col gap-[18px]">
            <PageHeader title="Registro" description="Todo lo que se hace desde la administración, con fecha y motivo." />
            {error && <Alert variant="destructive">{error}</Alert>}

            <section className="overflow-hidden rounded-2xl border bg-card">
                <div className="border-b p-3 sm:max-w-xs">
                    <Select aria-label="Tipo de acción" value={params.action} onChange={(e) => update({ action: e.target.value })}>
                        <option value="">Todas las acciones</option>
                        {Object.entries(ADMIN_ACTION_LABELS).map(([value, label]) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </Select>
                </div>

                {!data ? (
                    <div className="grid place-items-center py-14">
                        <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Cargando" />
                    </div>
                ) : data.items.length === 0 ? (
                    <p className="px-5 py-14 text-center text-sm text-muted-foreground">No hay acciones registradas.</p>
                ) : (
                    <>
                        <ul className={loading ? 'divide-y opacity-60' : 'divide-y'}>
                            {data.items.map((a) => {
                                const detail = detailText(a);
                                return (
                                    <li key={a.id} className="grid gap-0.5 px-5 py-3 text-sm">
                                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                                            <span className="font-semibold">
                                                {ADMIN_ACTION_LABELS[a.action] ?? a.action}
                                                {a.merchant && (
                                                    <>
                                                        {' · '}
                                                        <Link href={`/admin/comercios/${a.merchant.id}`} className="font-medium text-link hover:text-link-hover">
                                                            {a.merchant.name}
                                                        </Link>
                                                    </>
                                                )}
                                            </span>
                                            <span className="text-xs text-muted-foreground">{formatDateTime(a.createdAt)}</span>
                                        </div>
                                        {detail && <div className="text-muted-foreground">{detail}</div>}
                                        <div className="text-xs text-muted-foreground">Por {a.adminName ?? 'superadmin eliminado'}</div>
                                    </li>
                                );
                            })}
                        </ul>
                        <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} onPageSize={setPageSize} loading={loading} />
                    </>
                )}
            </section>
        </div>
    );
}
