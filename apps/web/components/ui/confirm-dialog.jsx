'use client';

import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/** Confirmación de una acción. `busy` bloquea el diálogo mientras se ejecuta. */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, onConfirm, busy, children }) {
    return (
        <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    {description && <DialogDescription>{description}</DialogDescription>}
                </DialogHeader>
                {children}
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
                        Cancelar
                    </Button>
                    <Button variant="navy" onClick={onConfirm} disabled={busy}>
                        {busy && <Loader2 className="animate-spin" aria-hidden />}
                        {confirmLabel}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
