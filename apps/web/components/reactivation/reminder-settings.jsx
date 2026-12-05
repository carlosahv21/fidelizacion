'use client';

import { useEffect, useState } from 'react';
import { formatRelativeDays, formatShortDate } from '@rebono/shared';
import { customersApi } from '@/lib/api';
import { Switch } from '@/components/ui/switch';

/**
 * Detalle del cliente (FID-29 / FID-30): si está inactivo, desde cuándo, último
 * recordatorio y la opción de no enviarle más (dueño y empleado).
 */
export function ReminderSettings({ customer, card, onChanged }) {
    const [enabled, setEnabled] = useState(!customer.noReminders);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        setEnabled(!customer.noReminders);
        setError(null);
    }, [customer.id, customer.noReminders]);

    const toggle = async (next) => {
        setBusy(true);
        setError(null);
        setEnabled(next);
        try {
            await customersApi.setReminders(customer.id, next);
            onChanged?.();
        } catch (err) {
            setEnabled(!next);
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const since = formatRelativeDays(card.lastStampAt ?? customer.createdAt);

    return (
        <div className="grid gap-2 rounded-xl border px-3.5 py-2.5 text-sm">
            {card.inactive && (
                <div className="text-amber-800">
                    <strong>Inactivo:</strong> {card.lastStampAt ? `su último sello fue ${since}` : `no ha venido desde que se registró (${since})`}.
                </div>
            )}
            {card.lastReminderAt && <div className="text-xs text-muted-foreground">Último recordatorio: {formatShortDate(card.lastReminderAt)}</div>}
            <label className="flex items-center justify-between gap-3">
                <span>
                    <span className="font-medium">Recordatorios cuando deja de venir</span>
                    <span className="block text-xs text-muted-foreground">
                        {card.walletLinkCreated ? 'Le llegan a su tarjeta de Google Wallet.' : 'Le llegarán cuando guarde su tarjeta en Wallet.'}
                    </span>
                </span>
                <Switch checked={enabled} onCheckedChange={toggle} disabled={busy} aria-label="Recibir recordatorios" />
            </label>
            {error && <div className="text-xs text-destructive">{error}</div>}
        </div>
    );
}
