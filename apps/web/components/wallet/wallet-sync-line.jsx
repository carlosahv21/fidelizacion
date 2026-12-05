'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, RefreshCw, TriangleAlert } from 'lucide-react';
import { formatRelativeDays } from '@rebono/shared';
import { cardsApi } from '@/lib/api';

/**
 * Estado del pase en Google Wallet en el detalle del cliente (FID-20):
 * al día, actualizando (se reintenta solo) o no se pudo actualizar.
 */
export function WalletSyncLine({ cardId, walletSync }) {
    const [state, setState] = useState(walletSync);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState(null);

    useEffect(() => {
        setState(walletSync);
        setMessage(null);
    }, [walletSync, cardId]);

    if (!state) return null;

    const retry = async () => {
        setBusy(true);
        setMessage(null);
        try {
            const res = await cardsApi.walletSync(cardId);
            if (res.walletSync) setState(res.walletSync);
            if (res.result !== 'ok') setMessage('Google no respondió: lo seguiremos intentando.');
        } catch (err) {
            setMessage(err.message);
        } finally {
            setBusy(false);
        }
    };

    const retryButton = (
        <button type="button" onClick={retry} disabled={busy} className="inline-flex items-center gap-1 font-semibold text-accent hover:underline disabled:opacity-60">
            {busy ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <RefreshCw className="size-3" aria-hidden />}
            Reintentar
        </button>
    );

    return (
        <div className="grid gap-0.5 text-xs">
            {state.status === 'ok' && (
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                    <CheckCircle2 className="size-3.5 text-success" aria-hidden />
                    Wallet: al día{state.syncedAt ? ` · actualizada ${formatRelativeDays(state.syncedAt).toLowerCase()}` : ''}
                </span>
            )}
            {state.status === 'pending' && (
                <span className="inline-flex flex-wrap items-center gap-1.5 text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin text-accent" aria-hidden />
                    Wallet: actualizando… (Google no respondió; se reintenta solo) {retryButton}
                </span>
            )}
            {state.status === 'error' && (
                <span className="inline-flex flex-wrap items-center gap-1.5 text-destructive">
                    <TriangleAlert className="size-3.5" aria-hidden />
                    Wallet: no se pudo actualizar su tarjeta {retryButton}
                </span>
            )}
            {message && <span className="text-muted-foreground">{message}</span>}
        </div>
    );
}
