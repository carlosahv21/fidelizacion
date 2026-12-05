'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
    AlertTriangle,
    CalendarClock,
    Check,
    Clock,
    FileStack,
    Gauge,
    Gift,
    Hash,
    Loader2,
    Minus,
    MoonStar,
    Plus,
    QrCode,
    Repeat,
    RotateCcw,
    ShieldAlert,
    ShieldCheck,
    Sparkles,
    TrendingUp,
    UserPlus,
    UserRound,
    Users,
    Zap,
} from 'lucide-react';
import { stampsLabel } from '@rebono/shared';
import { alertsApi, cardsApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

// Tipo de alerta → ícono y nombre corto para el filtro.
const KINDS = {
    card_hour_burst: { icon: Zap, label: 'Varios sellos en menos de una hora' },
    card_many_moments: { icon: Repeat, label: 'Sellos en varios momentos del día' },
    fast_completion: { icon: Sparkles, label: 'Tarjeta completada muy rápido' },
    same_day_redeem: { icon: Gift, label: 'Completó y canjeó el mismo día' },
    daily_max_streak: { icon: CalendarClock, label: 'Máximo diario varios días seguidos' },
    frequent_redeems: { icon: Gift, label: 'Dos premios en menos de una semana' },
    new_customer_stamps: { icon: UserPlus, label: 'Cliente nuevo con varios sellos' },
    stamp_burst: { icon: Gauge, label: 'Muchos sellos en una hora' },
    above_average: { icon: TrendingUp, label: 'Más sellos que de costumbre' },
    off_hours: { icon: MoonStar, label: 'Fuera del horario' },
    same_customer_often: { icon: Repeat, label: 'El mismo cliente muchas veces' },
    many_undos: { icon: RotateCcw, label: 'Muchos sellos deshechos' },
    same_person_redeem: { icon: UserRound, label: 'Premio entregado por quien dio los sellos' },
    many_signups: { icon: Users, label: 'Muchos clientes registrados en una hora' },
    no_qr_stamps: { icon: QrCode, label: 'Sellos sin escanear el QR' },
    consecutive_phones: { icon: Hash, label: 'Celulares casi seguidos' },
    qr_signup_burst: { icon: QrCode, label: 'Muchos registros por QR' },
    self_stamp: { icon: ShieldAlert, label: 'Movimiento en la propia tarjeta' },
    migration_full: { icon: FileStack, label: 'Tarjeta de cartón llena' },
    many_migrations: { icon: FileStack, label: 'Muchas tarjetas de cartón pasadas' },
};

const dateFormat = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short' });
const dateTimeFormat = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Enlace a Movimientos con los filtros de la alerta (o a otra página, p. ej. Clientes). */
function movementsHref(link) {
    if (link.href) return link.href;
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

function PendingList({ items: all, onReview }) {
    const [kind, setKind] = useState('');
    const kinds = [...new Set(all.map((a) => a.kind))];
    const active = kinds.includes(kind) ? kind : ''; // si ya no quedan de ese tipo, se ven todas
    const items = active ? all.filter((a) => a.kind === active) : all;
    if (all.length === 0) {
        return (
            <div className="flex items-center gap-2.5 py-2 text-sm text-muted-foreground">
                <ShieldCheck className="size-4 shrink-0 text-success" aria-hidden />
                Todo en orden en los últimos 30 días.
            </div>
        );
    }
    return (
        <div className="grid gap-2">
            {kinds.length > 1 && (
                <select
                    aria-label="Tipo de alerta"
                    value={active}
                    onChange={(e) => setKind(e.target.value)}
                    className="h-9 justify-self-start rounded-lg border bg-card px-3 text-sm"
                >
                    <option value="">Todos los tipos ({all.length})</option>
                    {kinds.map((k) => (
                        <option key={k} value={k}>
                            {KINDS[k]?.label ?? k} ({all.filter((a) => a.kind === k).length})
                        </option>
                    ))}
                </select>
            )}
        <ul className="grid gap-2">
            {items.map((a) => {
                const Icon = KINDS[a.kind]?.icon ?? ShieldAlert;
                return (
                    <li key={a.key} className="flex flex-wrap items-start gap-3 rounded-xl border bg-card px-3.5 py-3 sm:flex-nowrap">
                        <Icon className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
                        <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold">{a.title}</div>
                            <div className="text-sm text-muted-foreground">{a.detail}</div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                <span className="inline-flex items-center gap-1">
                                    <Clock className="size-3" aria-hidden /> {dateFormat.format(new Date(a.at))}
                                </span>
                                {a.photo && (
                                    <a
                                        href={cardsApi.migrationPhotoUrl(a.photo.cardId, a.photo.transactionId)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="font-semibold text-accent hover:underline"
                                    >
                                        Ver foto del cartón
                                    </a>
                                )}
                            </div>
                        </div>
                        <div className="flex shrink-0 gap-2">
                            <Button asChild size="sm" variant="outline">
                                <Link href={movementsHref(a.link)}>{a.link.href ? 'Ver clientes' : 'Ver movimientos'}</Link>
                            </Button>
                            <Button type="button" size="sm" onClick={() => onReview(a)}>
                                Revisar
                            </Button>
                        </div>
                    </li>
                );
            })}
        </ul>
        </div>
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

/** Lista de "Actividad para revisar" (FID-25): pendientes y revisadas. Solo dueño. */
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
        window.dispatchEvent(new Event('rebono:alerts-changed'));
    };

    if (pending.loading) {
        return (
            <div className="flex items-center gap-2 py-6 text-muted-foreground">
                <Loader2 className="size-5 animate-spin text-accent" aria-hidden /> Revisando la actividad…
            </div>
        );
    }
    const count = pending.items.length;

    return (
        <section className="rounded-2xl border bg-card px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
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
            {pending.error && <p className="mt-2 text-sm text-destructive">{pending.error}</p>}
            {notice && tab === 'pending' && <p className="mt-2 text-sm text-success">{notice}</p>}
            <div className="mt-3">{tab === 'pending' ? <PendingList items={pending.items} onReview={setReviewing} /> : <ReviewedList items={reviewed} />}</div>
            <ReviewDialog alert={reviewing} onOpenChange={(open) => !open && setReviewing(null)} onDone={onDone} />
        </section>
    );
}
