'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { adminApi } from '@/lib/api';
import { Alert } from '@/components/ui/alert';
import { PageHeader, Section, StatusBadge } from '@/components/admin/admin-ui';
import { WalletRetryButton, incidentLines } from '@/components/admin/incident-summary';

// Incidencias técnicas por comercio (FID-35).
export default function AdminIncidentsPage() {
    const [items, setItems] = useState(null);
    const [error, setError] = useState(null);

    const load = useCallback(() => {
        adminApi
            .incidents()
            .then((data) => {
                setItems(data);
                setError(null);
            })
            .catch((err) => setError(err.message));
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    return (
        <div className="flex flex-col gap-[18px]">
            <PageHeader
                title="Incidencias"
                description="Problemas técnicos por comercio: Google Wallet, avisos y recordatorios que fallaron (30 días) y cuentas bloqueadas."
            />
            {error && <Alert variant="destructive">{error}</Alert>}

            {items === null && !error && (
                <div className="grid place-items-center py-24">
                    <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Cargando" />
                </div>
            )}

            {items?.length === 0 && (
                <Section>
                    <p className="px-5 py-14 text-center text-sm text-muted-foreground">Ningún comercio tiene problemas técnicos.</p>
                </Section>
            )}

            {items?.map((m) => (
                <Section
                    key={m.id}
                    title={
                        <Link href={`/admin/comercios/${m.id}`} className="hover:underline">
                            {m.name}
                        </Link>
                    }
                    actions={<StatusBadge status={m.status} />}
                >
                    <div className="grid gap-3 px-5 py-4 text-sm">
                        <ul className="list-disc pl-5">
                            {incidentLines(m).map((line) => (
                                <li key={line}>{line}</li>
                            ))}
                        </ul>
                        {(m.cardErrors > 0 || m.programErrors > 0 || m.cardsPending > 0) && (
                            <WalletRetryButton merchantId={m.id} onDone={load} />
                        )}
                    </div>
                </Section>
            ))}
        </div>
    );
}
