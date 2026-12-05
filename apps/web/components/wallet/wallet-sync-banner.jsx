'use client';

import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, WalletCards } from 'lucide-react';
import { walletSyncApi } from '@/lib/api';
import { Button } from '@/components/ui/button';

/**
 * Aviso en Inicio cuando hay tarjetas (o plantillas) que no se pudieron
 * actualizar en Google Wallet después de reintentar 3 días (FID-20). Solo dueño.
 */
export function WalletSyncBanner() {
    const [summary, setSummary] = useState(null);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState(null);

    useEffect(() => {
        let alive = true;
        walletSyncApi
            .summary()
            .then((data) => alive && setSummary(data))
            .catch(() => {});
        return () => {
            alive = false;
        };
    }, []);

    const retry = async () => {
        setBusy(true);
        setNotice(null);
        try {
            const res = await walletSyncApi.retry();
            setSummary(res);
            setNotice(res.cardErrors + res.programErrors === 0 && res.cardsPending + res.programsPending === 0 ? 'Todo quedó al día en Wallet.' : null);
        } catch (err) {
            setNotice(err.message);
        } finally {
            setBusy(false);
        }
    };

    if (notice && !(summary?.cardErrors || summary?.programErrors)) {
        return <p className="text-sm text-success">{notice}</p>;
    }
    if (!summary || summary.cardErrors + summary.programErrors === 0) return null;

    const parts = [];
    if (summary.cardErrors) parts.push(summary.cardErrors === 1 ? '1 tarjeta' : `${summary.cardErrors} tarjetas`);
    if (summary.programErrors) parts.push(summary.programErrors === 1 ? 'la plantilla de tu programa' : `${summary.programErrors} plantillas`);

    return (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3">
            <WalletCards className="size-5 shrink-0 text-destructive" aria-hidden />
            <div className="min-w-0 flex-1 text-sm">
                <span className="font-semibold">No se ha podido actualizar en Google Wallet: {parts.join(' y ')}.</span>
                <span className="text-muted-foreground"> Tus clientes podrían ver sellos desactualizados en su celular.</span>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={retry} disabled={busy}>
                {busy ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
                Reintentar ahora
            </Button>
        </div>
    );
}
