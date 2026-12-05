'use client';

import { useEffect, useState } from 'react';
import { BellRing, Loader2 } from 'lucide-react';
import { formatRelativeDays, formatShortDate } from '@rebono/shared';
import { cardsApi, customersApi } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';

/**
 * Detalle del cliente (FID-29 / FID-30): si lleva tiempo sin venir, el botón para
 * enviarle un recordatorio, el último enviado y la opción de no enviarle más.
 * "Sin venir" no bloquea nada: con su próximo sello vuelve a estar activo.
 */
export function ReminderSettings({ customer, card, onChanged }) {
    const [enabled, setEnabled] = useState(!customer.noReminders);
    const [busy, setBusy] = useState(null); // 'toggle' | 'send'
    const [status, setStatus] = useState(null); // { canSend, reason }
    const [notice, setNotice] = useState(null);

    useEffect(() => {
        setEnabled(!customer.noReminders);
        setNotice(null);
    }, [customer.id, customer.noReminders]);

    useEffect(() => {
        if (!card.inactive) {
            setStatus(null);
            return undefined;
        }
        let alive = true;
        cardsApi
            .reminderStatus(card.id)
            .then((data) => alive && setStatus(data))
            .catch(() => alive && setStatus(null));
        return () => {
            alive = false;
        };
    }, [card.id, card.inactive, customer.noReminders, card.lastReminderAt]);

    const toggle = async (next) => {
        setBusy('toggle');
        setNotice(null);
        setEnabled(next);
        try {
            await customersApi.setReminders(customer.id, next);
            onChanged?.();
        } catch (err) {
            setEnabled(!next);
            setNotice({ ok: false, text: err.message });
        } finally {
            setBusy(null);
        }
    };

    const send = async () => {
        setBusy('send');
        setNotice(null);
        try {
            const res = await cardsApi.sendReminder(card.id);
            setStatus(res);
            setNotice({ ok: res.result === 'sent', text: res.result === 'sent' ? 'Recordatorio enviado a su Wallet.' : res.reason ?? 'Google no respondió: intenta en unos minutos.' });
            if (res.result === 'sent') onChanged?.();
        } catch (err) {
            setNotice({ ok: false, text: err.message });
        } finally {
            setBusy(null);
        }
    };

    const since = formatRelativeDays(card.lastStampAt ?? customer.createdAt);

    return (
        <div className={card.inactive ? 'grid gap-2.5 rounded-xl border border-amber-300/70 bg-amber-50/60 px-3.5 py-3 text-sm' : 'grid gap-2 rounded-xl border px-3.5 py-2.5 text-sm'}>
            {card.inactive && (
                <>
                    <div>
                        <div className="font-semibold text-amber-900">
                            {card.lastStampAt ? `Sin venir: su último sello fue ${since}` : `Sin venir desde que se registró (${since})`}
                        </div>
                        <div className="text-xs text-muted-foreground">Vuelve a estar activo con su próximo sello.</div>
                    </div>
                    <div className="grid gap-1">
                        <Button type="button" size="sm" onClick={send} disabled={!status?.canSend || Boolean(busy)} className="justify-self-start">
                            {busy === 'send' ? <Loader2 className="animate-spin" aria-hidden /> : <BellRing aria-hidden />}
                            Enviarle un recordatorio
                        </Button>
                        {status && !status.canSend && status.reason && <span className="text-xs text-muted-foreground">{status.reason}.</span>}
                    </div>
                </>
            )}
            {card.lastReminderAt && <div className="text-xs text-muted-foreground">Último recordatorio: {formatShortDate(card.lastReminderAt)}</div>}
            <label className="flex items-center justify-between gap-3">
                <span>
                    <span className="font-medium">Recordatorios cuando deja de venir</span>
                    <span className="block text-xs text-muted-foreground">
                        {card.walletLinkCreated ? 'Le llegan a su tarjeta de Google Wallet.' : 'Le llegarán cuando guarde su tarjeta en Wallet.'}
                    </span>
                </span>
                <Switch checked={enabled} onCheckedChange={toggle} disabled={Boolean(busy)} aria-label="Recibir recordatorios" />
            </label>
            {notice && <div className={notice.ok ? 'text-xs text-success' : 'text-xs text-destructive'}>{notice.text}</div>}
        </div>
    );
}
