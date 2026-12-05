'use client';

import { useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { adminApi } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Líneas de incidencias de un comercio. Vacío = sin problemas. */
export function incidentLines(i) {
    const lines = [];
    if (i.cardErrors) lines.push(`${plural(i.cardErrors, 'tarjeta', 'tarjetas')} con error en Google Wallet`);
    if (i.programErrors) lines.push(`${plural(i.programErrors, 'programa', 'programas')} con error en Google Wallet`);
    if (i.cardsPending) lines.push(`${plural(i.cardsPending, 'tarjeta pendiente', 'tarjetas pendientes')} de actualizar en Wallet`);
    if (i.walletNoticesFailed) lines.push(`${plural(i.walletNoticesFailed, 'aviso de Wallet fallido', 'avisos de Wallet fallidos')} (30 días)`);
    if (i.remindersFailed) lines.push(`${plural(i.remindersFailed, 'recordatorio fallido', 'recordatorios fallidos')} (30 días)`);
    if (i.lockedUsers) lines.push(`${plural(i.lockedUsers, 'cuenta bloqueada', 'cuentas bloqueadas')} ahora`);
    return lines;
}

/** Botón "Reintentar Wallet" de un comercio. */
export function WalletRetryButton({ merchantId, onDone, className }) {
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState(null);
    const [failed, setFailed] = useState(false);

    const retry = async () => {
        setBusy(true);
        setMessage(null);
        try {
            const data = await adminApi.walletRetry(merchantId);
            setFailed(false);
            setMessage(data.message);
            onDone?.(data.incidents);
        } catch (err) {
            setFailed(true);
            setMessage(err.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className={cn('flex flex-wrap items-center gap-2', className)}>
            <Button variant="outline" size="sm" onClick={retry} disabled={busy}>
                {busy ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
                {busy ? 'Reintentando…' : 'Reintentar Wallet'}
            </Button>
            {message && <span className={cn('text-xs', failed ? 'text-destructive' : 'text-muted-foreground')}>{message}</span>}
        </div>
    );
}
