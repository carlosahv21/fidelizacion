'use client';

import { useEffect, useState } from 'react';
import { BellRing, Loader2 } from 'lucide-react';
import { reactivationApi } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

const people = (n) => (n === 1 ? '1 cliente' : `${n} clientes`);

/**
 * Barra del filtro "Inactivos" (FID-30), solo dueño: a cuántos se les puede
 * enviar el recordatorio ahora y el botón para hacerlo.
 */
export function ReminderBar({ reloadKey, onSent }) {
    const [preview, setPreview] = useState(null);
    const [confirm, setConfirm] = useState(false);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState(null);

    useEffect(() => {
        let alive = true;
        reactivationApi
            .preview()
            .then((data) => alive && setPreview(data))
            .catch(() => {});
        return () => {
            alive = false;
        };
    }, [reloadKey]);

    const send = async () => {
        setBusy(true);
        try {
            const res = await reactivationApi.send();
            setPreview(res);
            setNotice({ ok: res.sent > 0, text: res.sent > 0 ? `Enviamos ${res.sent === 1 ? '1 recordatorio' : `${res.sent} recordatorios`}.` : res.failed ? 'Google no respondió: intenta de nuevo en unos minutos.' : 'No había recordatorios para enviar.' });
            setConfirm(false);
            onSent?.();
        } catch (err) {
            setNotice({ ok: false, text: err.message });
            setConfirm(false);
        } finally {
            setBusy(false);
        }
    };

    if (!preview || preview.inactive === 0) return null;

    const why = [
        preview.noWallet && `${people(preview.noWallet)} sin Wallet`,
        preview.recent && `${people(preview.recent)} con recordatorio hace menos de 7 días`,
        preview.max && `${people(preview.max)} ya con 2 recordatorios`,
        preview.optedOut && `${people(preview.optedOut)} que pidieron no recibirlos`,
    ].filter(Boolean);

    return (
        <div className="grid gap-2 border-b bg-amber-50/60 px-3 py-2.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                    <strong>{people(preview.ready)}</strong> {preview.ready === 1 ? 'puede' : 'pueden'} recibir un recordatorio ahora
                    {why.length > 0 && <span className="text-muted-foreground"> · {why.join(' · ')}</span>}
                </span>
                <Button type="button" size="sm" onClick={() => setConfirm(true)} disabled={preview.ready === 0 || busy}>
                    {busy ? <Loader2 className="animate-spin" aria-hidden /> : <BellRing aria-hidden />}
                    Enviar recordatorio ahora
                </Button>
            </div>
            {notice && <span className={notice.ok ? 'text-success' : 'text-destructive'}>{notice.text}</span>}
            <ConfirmDialog
                open={confirm}
                onOpenChange={setConfirm}
                title="¿Enviar el recordatorio?"
                description={`Le llegará una notificación en su tarjeta de Google Wallet a ${people(preview.ready)}. El texto es el de Programas → Clientes que dejan de venir.`}
                confirmLabel="Sí, enviar"
                onConfirm={send}
                busy={busy}
            />
        </div>
    );
}
