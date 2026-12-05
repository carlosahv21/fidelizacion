'use client';

import { useState } from 'react';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

/** Confirmación con motivo obligatorio (suspender o reactivar un comercio). */
export function ReasonDialog({ open, onOpenChange, title, description, confirmLabel, onConfirm }) {
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const change = (next) => {
        onOpenChange(next);
        if (!next) {
            setReason('');
            setError(null);
        }
    };

    const confirm = async () => {
        if (reason.trim().length < 5) {
            setError('Escribe el motivo (al menos 5 caracteres)');
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await onConfirm(reason.trim());
            change(false);
        } catch (err) {
            setError(err.fields?.reason ?? err.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <ConfirmDialog open={open} onOpenChange={change} title={title} description={description} confirmLabel={confirmLabel} onConfirm={confirm} busy={busy}>
            <div className="grid gap-2">
                <Label htmlFor="reason">Motivo</Label>
                <Textarea id="reason" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={Boolean(error)} />
                {error && <p className="text-sm text-destructive">{error}</p>}
                <p className="text-xs text-muted-foreground">Queda en el registro de acciones.</p>
            </div>
        </ConfirmDialog>
    );
}
