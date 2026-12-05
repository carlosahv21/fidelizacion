'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Check, Clock, Gauge, Loader2, Minus, Plus, RotateCcw, ShieldAlert, ShieldCheck, UserRound, Zap } from 'lucide-react';
import { stampsLabel } from '@rebono/shared';
import { alertsApi, cardsApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const ICONS = {
    fast_completion: Zap,
    same_person_redeem: UserRound,
    many_undos: RotateCcw,
    stamp_burst: Gauge,
    self_stamp: ShieldAlert,
};

const dateFormat = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short' });
const dateTimeFormat = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Enlace a Movimientos con los filtros de la alerta. */
function movementsHref(link) {
    const q = new URLSearchParams({ range: 'custom', from: link.from, to: link.to });
    if (link.type) q.set('type', link.type);
    if (link.userId) q.set('userId', link.userId);
    if (link.cardId) {
        q.set('cardId', link.cardId);
        if (link.customerName) q.set('cliente', link.customerName);
    }
    return `/panel/movimientos?${q}`;
}

function OutcomeOption({ selected, onSelect, icon: Icon, title, text, tone }) {
    return (
        <button
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={onSelect}
            className={cn(
                'flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-left transition',
                selected ? (tone === 'ok' ? 'border-success bg-success/5' : 'border-amber-500 bg-amber-50') : 'hover:bg-muted'
            )}
        >
            <Icon className={cn('mt-0.5 size-4 shrink-0', tone === 'ok' ? 'text-success' : 'text-amber-700')} aria-hidden />
            <span>
                <span className="block text-sm font-semibold">{title}</span>
                <span className="block text-xs text-muted-foreground">{text}</span>
            </span>
        </button>
    );
}

/** Revisar una alerta: qué pasó, nota y, si hay problema, quitar sellos o ir a Equipo. */
function ReviewDialog({ alert, onOpenChange, onDone }) {
    const [outcome, setOutcome] = useState(null);
    const [note, setNote] = useState('');
    const [remove, setRemove] = useState(0);
    const [card, setCard] = useState(null); // { currentStamps, stampsRequired }
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const cardId = alert?.link?.cardId;

    useEffect(() => {
        if (!alert) return;
        setOutcome(null);
        setNote('');
        setRemove(0);
        setError(null);
        setCard(null);
        if (alert.link.cardId) {
            cardsApi
                .lookup(alert.link.cardId)
                .then((res) => setCard({ currentStamps: res.card.currentStamps, stampsRequired: res.card.stampsRequired }))
                .catch(() => setCard(null));
        }
    }, [alert]);

    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            const result = await alertsApi.review({
                key: alert.key,
                outcome,
                note: note.trim() || undefined,
                removeStamps: outcome === 'problem' && remove > 0 ? remove : undefined,
            });
            onDone(alert, result);
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    };

    const max = card?.currentStamps ?? 0;

    return (
        <Dialog open={Boolean(alert)} onOpenChange={(open) => !saving && onOpenChange(open)}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{alert?.title}</DialogTitle>
                    <DialogDescription>{alert?.detail}</DialogDescription>
                </DialogHeader>
                {alert && (
                    <div className="grid gap-4">
                        {error && <Alert variant="destructive">{error}</Alert>}
                        <div role="radiogroup" aria-label="¿Qué pasó?" className="grid gap-2 sm:grid-cols-2">
                            <OutcomeOption
                                selected={outcome === 'ok'}
                                onSelect={() => setOutcome('ok')}
                                icon={Check}
                                tone="ok"
                                title="Está bien"
                                text="Tiene explicación (compra grande, error corregido…)."
                            />
                            <OutcomeOption
                                selected={outcome === 'problem'}
                                onSelect={() => setOutcome('problem')}
                                icon={AlertTriangle}
                                tone="problem"
                                title="Hay un problema"
                                text="Sellos que no correspondían o mal uso."
                            />
                        </div>

                        {outcome === 'problem' && (cardId || alert.person) && (
                            <div className="grid gap-3 rounded-xl border bg-muted/30 px-3.5 py-3">
                                {cardId && (
                                    <div className="grid gap-2">
                                        <div className="text-sm font-semibold">Quitar sellos a {alert.link.customerName}</div>
                                        {card === null ? (
                                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                                <Loader2 className="size-3.5 animate-spin" aria-hidden /> Consultando la tarjeta…
                                            </div>
                                        ) : max === 0 ? (
                                            <p className="text-xs text-muted-foreground">La tarjeta no tiene sellos ahora (quizás ya canjeó el premio).</p>
                                        ) : (
                                            <>
                                                <div className="flex items-center gap-2">
                                                    <Button type="button" variant="outline" size="icon" aria-label="Menos" onClick={() => setRemove(Math.max(0, remove - 1))} disabled={remove <= 0}>
                                                        <Minus aria-hidden />
                                                    </Button>
                                                    <span className="w-8 text-center text-lg font-bold" aria-live="polite">
                                                        {remove}
                                                    </span>
                                                    <Button type="button" variant="outline" size="icon" aria-label="Más" onClick={() => setRemove(Math.min(max, remove + 1))} disabled={remove >= max}>
                                                        <Plus aria-hidden />
                                                    </Button>
                                                    <span className="text-xs text-muted-foreground">
                                                        Tiene {card.currentStamps} de {card.stampsRequired}
                                                        {remove > 0 && ` · quedará con ${card.currentStamps - remove}`}
                                                    </span>
                                                </div>
                                                <p className="text-xs text-muted-foreground">Queda en Movimientos como un ajuste con tu nota, y su tarjeta en Wallet se actualiza.</p>
                                            </>
                                        )}
                                    </div>
                                )}
                                {alert.person && (
                                    <div className="text-sm">
                                        <Link href="/panel/equipo" className="font-semibold text-accent underline-offset-2 hover:underline">
                                            Ir a Equipo
                                        </Link>{' '}
                                        <span className="text-muted-foreground">para desactivar a {alert.person.name} si hace falta.</span>
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="grid gap-2">
                            <Label htmlFor="review-note">Nota (opcional)</Label>
                            <Textarea id="review-note" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Qué encontraste o qué hiciste" />
                        </div>

                        <Button type="button" onClick={save} disabled={!outcome || saving}>
                            {saving && <Loader2 className="animate-spin" aria-hidden />}
                            {outcome === 'problem' && remove > 0 ? `Guardar y quitar ${stampsLabel(remove)}` : 'Guardar revisión'}
                        </Button>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}

function PendingList({ items, onReview }) {
    if (items.length === 0) {
        return (
            <div className="flex items-center gap-2.5 py-2 text-sm text-muted-foreground">
                <ShieldCheck className="size-4 shrink-0 text-success" aria-hidden />
                Todo en orden en los últimos 30 días.
            </div>
        );
    }
    return (
        <ul className="grid gap-2">
            {items.map((a) => {
                const Icon = ICONS[a.kind] ?? ShieldAlert;
                return (
                    <li key={a.key} className="flex flex-wrap items-start gap-3 rounded-xl border bg-card px-3.5 py-3 sm:flex-nowrap">
                        <Icon className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
                        <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold">{a.title}</div>
                            <div className="text-sm text-muted-foreground">{a.detail}</div>
                            <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                                <Clock className="size-3" aria-hidden /> {dateFormat.format(new Date(a.at))}
                            </div>
                        </div>
                        <div className="flex shrink-0 gap-2">
                            <Button asChild size="sm" variant="outline">
                                <Link href={movementsHref(a.link)}>Ver movimientos</Link>
                            </Button>
                            <Button type="button" size="sm" onClick={() => onReview(a)}>
                                Revisar
                            </Button>
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}

function ReviewedList({ items }) {
    if (items === null) {
        return (
            <div className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden /> Cargando…
            </div>
        );
    }
    if (items.length === 0) return <p className="py-2 text-sm text-muted-foreground">Aún no has revisado ninguna alerta.</p>;
    return (
        <ul className="grid gap-2">
            {items.map((r) => (
                <li key={r.id} className="rounded-xl border bg-card px-3.5 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{r.title ?? 'Alerta revisada'}</span>
                        <span
                            className={cn(
                                'rounded-full px-2 py-0.5 text-xs font-semibold',
                                r.outcome === 'problem' ? 'bg-amber-100 text-amber-900' : 'bg-success/10 text-success'
                            )}
                        >
                            {r.outcome === 'problem' ? 'Hay un problema' : 'Está bien'}
                        </span>
                    </div>
                    {r.detail && <div className="text-sm text-muted-foreground">{r.detail}</div>}
                    {r.note && <div className="mt-1 text-sm">“{r.note}”</div>}
                    <div className="mt-1 text-xs text-muted-foreground">
                        Revisada por {r.reviewedBy ?? 'alguien del equipo'} el {dateTimeFormat.format(new Date(r.reviewedAt))}
                        {r.stampsRemoved > 0 && ` · se quitaron ${stampsLabel(r.stampsRemoved)}`}
                    </div>
                </li>
            ))}
        </ul>
    );
}

/** "Actividad para revisar" en Inicio (FID-25), solo para el dueño. */
export function ReviewAlerts() {
    const [tab, setTab] = useState('pending');
    const [pending, setPending] = useState({ loading: true, error: null, items: [] });
    const [reviewed, setReviewed] = useState(null);
    const [reviewing, setReviewing] = useState(null);
    const [notice, setNotice] = useState(null);

    useEffect(() => {
        let alive = true;
        alertsApi
            .list()
            .then((items) => alive && setPending({ loading: false, error: null, items }))
            .catch((err) => alive && setPending({ loading: false, error: err.message, items: [] }));
        return () => {
            alive = false;
        };
    }, []);

    const loadReviewed = useCallback(() => {
        setReviewed(null);
        alertsApi
            .reviewed()
            .then(setReviewed)
            .catch(() => setReviewed([]));
    }, []);

    const openTab = (next) => {
        setTab(next);
        if (next === 'reviewed') loadReviewed();
    };

    const onDone = (alert, result) => {
        setReviewing(null);
        setPending((s) => ({ ...s, items: s.items.filter((a) => a.key !== alert.key) }));
        setNotice(result.removed ? `Revisada. Se quitaron ${stampsLabel(result.removed.removed)} a ${alert.link.customerName}.` : 'Alerta revisada.');
    };

    if (pending.loading) return null;
    const count = pending.items.length;

    return (
        <section className={cn('rounded-2xl border px-5 py-4', count > 0 ? 'border-amber-300/70 bg-amber-50/60' : 'bg-card')}>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    {count > 0 ? <ShieldAlert className="size-5 text-amber-700" aria-hidden /> : <ShieldCheck className="size-5 text-success" aria-hidden />}
                    <h2 className="font-display text-[16px] font-bold">Actividad para revisar</h2>
                </div>
                <div role="tablist" className="flex gap-1 rounded-full border bg-card p-0.5 text-sm">
                    {[
                        { value: 'pending', label: `Pendientes${count ? ` (${count})` : ''}` },
                        { value: 'reviewed', label: 'Revisadas' },
                    ].map((t) => (
                        <button
                            key={t.value}
                            type="button"
                            role="tab"
                            aria-selected={tab === t.value}
                            onClick={() => openTab(t.value)}
                            className={cn('rounded-full px-3 py-1 font-medium transition', tab === t.value ? 'bg-navy text-white' : 'hover:bg-muted')}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
            </div>
            {tab === 'pending' && count > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">
                    Movimientos poco comunes de los últimos 30 días. No significan fraude: revísalos y anota qué pasó.
                </p>
            )}
            {pending.error && <p className="mt-2 text-sm text-destructive">{pending.error}</p>}
            {notice && tab === 'pending' && <p className="mt-2 text-sm text-success">{notice}</p>}
            <div className="mt-3">{tab === 'pending' ? <PendingList items={pending.items} onReview={setReviewing} /> : <ReviewedList items={reviewed} />}</div>
            <ReviewDialog alert={reviewing} onOpenChange={(open) => !open && setReviewing(null)} onDone={onDone} />
        </section>
    );
}
