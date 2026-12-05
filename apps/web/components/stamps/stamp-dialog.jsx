'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { cardsApi } from '@/lib/api';
import { ScanResult } from '@/components/scanner/scan-result';
import { Alert } from '@/components/ui/alert';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { StampPanel } from './stamp-panel';

/** "Dar sello" desde Clientes (FID-22): el mismo panel del Escáner, en un diálogo. */
export function StampDialog({ cardId, merchant, open, onOpenChange, onChanged, autoMigrate = false }) {
    const [state, setState] = useState({ loading: true, error: null, result: null });
    const [changed, setChanged] = useState(false);

    useEffect(() => {
        if (!open || !cardId) return undefined;
        let alive = true;
        setChanged(false);
        setState({ loading: true, error: null, result: null });
        cardsApi
            .lookup(cardId)
            .then((result) => alive && setState({ loading: false, error: null, result }))
            .catch((err) => alive && setState({ loading: false, error: err.message, result: null }));
        return () => {
            alive = false;
        };
    }, [open, cardId]);

    const close = (next) => {
        if (!next && changed) onChanged?.();
        onOpenChange(next);
    };

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="max-h-[92dvh] overflow-y-auto p-0 sm:max-w-md">
                <DialogHeader className="sr-only">
                    <DialogTitle>Dar sello</DialogTitle>
                </DialogHeader>
                {state.loading && (
                    <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
                        <Loader2 className="size-5 animate-spin text-accent" aria-hidden /> Cargando la tarjeta…
                    </div>
                )}
                {state.error && <Alert variant="destructive" className="m-5">{state.error}</Alert>}
                {state.result && (
                    <ScanResult result={state.result} merchant={merchant}>
                        <StampPanel
                            result={state.result}
                            origin="clientes"
                            autoMigrate={autoMigrate}
                            onRefresh={(result) => {
                                setChanged(true);
                                setState((s) => ({ ...s, result }));
                            }}
                        />
                    </ScanResult>
                )}
            </DialogContent>
        </Dialog>
    );
}
