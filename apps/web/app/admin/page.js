'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { formatRelativeDays } from '@rebono/shared';
import { adminApi } from '@/lib/api';
import { Alert } from '@/components/ui/alert';
import { ColumnChart, Legend } from '@/components/dashboard/charts';
import { PageHeader, Section, Stat, formatDate, formatNumber } from '@/components/admin/admin-ui';

const STAMP_SERIES = [{ key: 'stamps', label: 'Sellos', className: 'bg-accent' }];
const MERCHANT_SERIES = [{ key: 'merchants', label: 'Comercios nuevos', className: 'bg-primary' }];

const chartData = (series, key) =>
    series.map((d) => {
        const [, m, day] = d.day.split('-');
        return { label: `${day}/${m}`, short: String(Number(day)), values: { [key]: d[key] } };
    });

const trio = ({ today, d7 }) => (
    <>
        Hoy <span className="font-semibold text-foreground">{formatNumber(today)}</span> · 7 días{' '}
        <span className="font-semibold text-foreground">{formatNumber(d7)}</span>
    </>
);

// Métricas globales (FID-35).
export default function AdminHomePage() {
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        adminApi.metrics().then(setData).catch((err) => setError(err.message));
    }, []);

    if (error) return <Alert variant="destructive">{error}</Alert>;
    if (!data) {
        return (
            <div className="grid place-items-center py-24">
                <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Cargando" />
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-[18px]">
            <PageHeader title="Rebono en cifras" description="Todos los comercios. Las fechas van en hora de Colombia." />

            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <Stat
                    label="Comercios activos"
                    value={data.merchants.active}
                    footer={`${data.merchants.new30d} nuevos en 30 días · ${data.merchants.suspended} suspendidos`}
                />
                <Stat label="Clientes" value={data.customers} footer="Sin contar la papelera" />
                <Stat label="Tarjetas en Wallet" value={data.walletCards} footer="Guardadas en Google Wallet" />
                <Stat label="Sellos en 30 días" value={data.stamps.d30} footer={trio(data.stamps)} />
                <Stat label="Canjes en 30 días" value={data.redemptions.d30} footer={trio(data.redemptions)} />
            </div>

            <div className="grid gap-3.5 lg:grid-cols-2">
                <Section title="Sellos por día (30 días)">
                    <div className="grid gap-3 px-5 py-4">
                        <ColumnChart data={chartData(data.series, 'stamps')} series={STAMP_SERIES} labelEvery={3} />
                        <Legend series={STAMP_SERIES} />
                    </div>
                </Section>
                <Section title="Comercios nuevos por día (30 días)">
                    <div className="grid gap-3 px-5 py-4">
                        <ColumnChart data={chartData(data.series, 'merchants')} series={MERCHANT_SERIES} labelEvery={3} />
                        <Legend series={MERCHANT_SERIES} />
                    </div>
                </Section>
            </div>

            <Section title={`Sin movimientos en ${data.inactiveDays} días`}>
                {data.inactiveMerchants.length === 0 ? (
                    <p className="px-5 py-8 text-center text-sm text-muted-foreground">Todos los comercios activos tuvieron movimientos.</p>
                ) : (
                    <ul className="divide-y">
                        {data.inactiveMerchants.map((m) => (
                            <li key={m.id}>
                                <Link href={`/admin/comercios/${m.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-muted">
                                    <span className="min-w-0">
                                        <span className="block font-semibold">{m.name}</span>
                                        <span className="block text-xs text-muted-foreground">
                                            {m.owner ? `${m.owner.name} · ${m.owner.email}${m.owner.phone ? ` · ${m.owner.phone}` : ''}` : 'Sin dueño'}
                                        </span>
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        {m.lastActivityAt
                                            ? `Último movimiento ${formatRelativeDays(m.lastActivityAt)}`
                                            : `Sin movimientos desde que se registró (${formatDate(m.createdAt)})`}
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </Section>
        </div>
    );
}
