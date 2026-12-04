'use client';

import { useEffect, useState } from 'react';
import { Gift, Loader2, Minus, Plus, Stamp, Undo2 } from 'lucide-react';
import { STAMP_MODES, stampsLabel } from '@rebono/shared';
import { cardsApi } from '@/lib/api';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

const mmss = (ms) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Cuenta regresiva del "Deshacer" con la hora del servidor (no la del celular). */
function useCountdown(deadline) {
    const [left, setLeft] = useState(0);
    useEffect(() => {
        if (!deadline) return undefined;
        const tick = () => setLeft(deadline.serverMs - (Date.now() + deadline.offset));
        tick();
        const t = setInterval(tick, 1000);
        return () => clearInterval(t);
    }, [deadline]);
    return left;
}

/**
 * Dar sellos a la tarjeta encontrada (FID-22). Se usa en el Escáner y en Clientes.
 * `result`: respuesta de /cards/lookup. `onRefresh(next)`: tarjeta actualizada tras sellar o deshacer.
 * `origin` (FID-24): desde dónde se hace (escaner_qr, escaner_codigo, escaner_busqueda, clientes).
 */
export function StampPanel({ result, onRefresh, origin }) {
    const { card, customer, program, today, state } = result;
    const isPurchase = program.stampMode === STAMP_MODES.PURCHASE;
    const [quantity, setQuantity] = useState(1);
    const [busy, setBusy] = useState(null); // 'stamp' | 'undo'
    const [error, setError] = useState(null);
    const [last, setLast] = useState(null); // último sello dado en esta pantalla
    const [undone, setUndone] = useState(null);
    const left = useCountdown(last?.deadline);
    // Canje (FID-23)
    const [confirmRedeem, setConfirmRedeem] = useState(false);
    const [redeemed, setRedeemed] = useState(null);
    const [redeemUndone, setRedeemUndone] = useState(false);
    const redeemLeft = useCountdown(redeemed?.deadline);

    const max = today.available;
    const qty = Math.min(Math.max(1, quantity), Math.max(1, max));
    const canStamp = state === 'active' && max > 0;
    const canRedeem = state === 'reward_pending';
    const firstName = customer.name.split(' ')[0];

    const deadlineOf = (res) => ({
        serverMs: new Date(res.undoableUntil).getTime(),
        offset: new Date(res.serverNow).getTime() - Date.now(),
    });

    const refresh = async () => onRefresh(await cardsApi.lookup(card.id));

    const give = async () => {
        setError(null);
        setUndone(null);
        setBusy('stamp');
        try {
            const res = await cardsApi.stamp(card.id, isPurchase ? qty : 1, origin);
            if (navigator.vibrate) navigator.vibrate(res.completed ? [80, 60, 160] : 100);
            setLast({
                ...res,
                deadline: {
                    serverMs: new Date(res.undoableUntil).getTime(),
                    offset: new Date(res.serverNow).getTime() - Date.now(),
                },
            });
            setQuantity(1);
            await refresh();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(null);
        }
    };

    const redeem = async () => {
        setError(null);
        setRedeemUndone(false);
        setBusy('redeem');
        try {
            const res = await cardsApi.redeem(card.id, card.cycle, origin);
            if (navigator.vibrate) navigator.vibrate([80, 60, 160]);
            setRedeemed({ ...res, deadline: deadlineOf(res) });
            setLast(null);
            setUndone(null);
            setConfirmRedeem(false);
            await refresh();
        } catch (err) {
            setConfirmRedeem(false);
            setError(err.message);
            // Si ya lo canjearon en otra caja, se muestra la tarjeta como está ahora.
            if (err.code === 'ALREADY_REDEEMED' || err.code === 'REWARD_EXPIRED') await refresh().catch(() => {});
        } finally {
            setBusy(null);
        }
    };

    const undoRedeem = async () => {
        setError(null);
        setBusy('undo-redeem');
        try {
            await cardsApi.undoRedemption(card.id, redeemed.transactionId);
            setRedeemed(null);
            setRedeemUndone(true);
            await refresh();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(null);
        }
    };

    const undo = async () => {
        setError(null);
        setBusy('undo');
        try {
            const res = await cardsApi.undoStamp(card.id, last.transactionId);
            setUndone(res);
            setLast(null);
            await refresh();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(null);
        }
    };

    return (
        <div className="grid gap-3">
            {error && <Alert variant="destructive">{error}</Alert>}

            {redeemed && (
                <div className="grid gap-3 rounded-xl border border-success/30 bg-success/5 px-4 py-3">
                    <div className="flex items-start gap-3 text-success">
                        <Gift className="mt-0.5 size-5 shrink-0" aria-hidden />
                        <div>
                            <div className="font-semibold">
                                Premio entregado · {redeemed.currentStamps} de {redeemed.stampsRequired}
                            </div>
                            <div className="text-sm">
                                {firstName} recibió {redeemed.rewardDescription}. Su tarjeta empezó de nuevo.
                            </div>
                        </div>
                    </div>
                    {redeemLeft > 0 && (
                        <Button type="button" variant="outline" size="sm" onClick={undoRedeem} disabled={Boolean(busy)} className="justify-self-start">
                            {busy === 'undo-redeem' ? <Loader2 className="animate-spin" aria-hidden /> : <Undo2 aria-hidden />}
                            Deshacer canje ({mmss(redeemLeft)})
                        </Button>
                    )}
                </div>
            )}

            {redeemUndone && <Alert>Canje deshecho: el premio vuelve a estar listo.</Alert>}

            {canRedeem && (
                <Button type="button" size="lg" onClick={() => setConfirmRedeem(true)} disabled={Boolean(busy)} className="h-auto min-h-14 py-3 text-base whitespace-normal">
                    <Gift aria-hidden /> Canjear premio: {program.rewardDescription}
                </Button>
            )}

            {last && (
                <div className="grid gap-3 rounded-xl border border-success/30 bg-success/5 px-4 py-3">
                    <div className="flex items-start gap-3 text-success">
                        {last.completed ? <Gift className="mt-0.5 size-5 shrink-0" aria-hidden /> : <Stamp className="mt-0.5 size-5 shrink-0" aria-hidden />}
                        <div>
                            <div className="font-semibold">
                                {last.completed
                                    ? `¡Premio listo! ${customer.name.split(' ')[0]} completó su tarjeta`
                                    : `${last.added === 1 ? 'Sello registrado' : `${last.added} sellos registrados`} · ${last.currentStamps} de ${last.stampsRequired}`}
                            </div>
                            {last.completed && <div className="text-sm">Le avisamos en su celular. El canje se hace cuando venga por su premio.</div>}
                        </div>
                    </div>
                    {left > 0 && (
                        <Button type="button" variant="outline" size="sm" onClick={undo} disabled={Boolean(busy)} className="justify-self-start">
                            {busy === 'undo' ? <Loader2 className="animate-spin" aria-hidden /> : <Undo2 aria-hidden />}
                            Deshacer ({mmss(left)})
                        </Button>
                    )}
                </div>
            )}

            {undone && (
                <Alert>
                    {undone.removed === 1 ? 'Sello deshecho' : `${undone.removed} sellos deshechos`} · {undone.currentStamps} de {undone.stampsRequired}
                </Alert>
            )}

            {canStamp && (
                <div className="grid gap-3">
                    {isPurchase && max > 1 && (
                        <div className="flex items-center justify-between gap-3">
                            <span className="text-sm font-medium">¿Cuántos productos?</span>
                            <div className="flex items-center gap-2">
                                <Button type="button" variant="outline" size="icon" aria-label="Menos" onClick={() => setQuantity(qty - 1)} disabled={qty <= 1 || Boolean(busy)}>
                                    <Minus aria-hidden />
                                </Button>
                                <span className="w-8 text-center text-lg font-bold" aria-live="polite">
                                    {qty}
                                </span>
                                <Button type="button" variant="outline" size="icon" aria-label="Más" onClick={() => setQuantity(qty + 1)} disabled={qty >= max || Boolean(busy)}>
                                    <Plus aria-hidden />
                                </Button>
                            </div>
                        </div>
                    )}
                    <Button type="button" size="lg" onClick={give} disabled={Boolean(busy)} className="h-14 text-base">
                        {busy === 'stamp' ? <Loader2 className="animate-spin" aria-hidden /> : <Stamp aria-hidden />}
                        {isPurchase && qty > 1 ? `Dar ${qty} sellos` : 'Dar sello'}
                    </Button>
                    {isPurchase && (
                        <p className="text-center text-xs text-muted-foreground">
                            Puede recibir hasta {stampsLabel(max)} más ahora.
                        </p>
                    )}
                </div>
            )}

            <ConfirmDialog
                open={confirmRedeem}
                onOpenChange={setConfirmRedeem}
                title="¿Entregar el premio?"
                description={`¿Entregar ${program.rewardDescription} a ${customer.name}? Su tarjeta vuelve a 0 sellos.`}
                confirmLabel="Sí, entregar"
                onConfirm={redeem}
                busy={busy === 'redeem'}
            />
        </div>
    );
}
