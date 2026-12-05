'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, KeyRound, Loader2, Pause, Play } from 'lucide-react';
import { ADMIN_ACTION_LABELS, formatRelativeDays } from '@rebono/shared';
import { adminApi } from '@/lib/api';
import { ROLE_LABELS } from '@/lib/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { TemporaryPassword } from '@/components/panel/temporary-password';
import { PageHeader, Section, Stat, StatusBadge, formatDate, formatDateTime } from '@/components/admin/admin-ui';
import { ReasonDialog } from '@/components/admin/reason-dialog';
import { WalletRetryButton, incidentLines } from '@/components/admin/incident-summary';

const STAMP_MODES = { purchase: 'Por compra', visit: 'Por visita' };

function Row({ label, children }) {
    return (
        <div className="grid grid-cols-[130px_1fr] gap-3 px-5 py-2.5 text-sm">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words">{children || '—'}</dd>
        </div>
    );
}

// Detalle de un comercio (FID-35).
export default function AdminMerchantPage() {
    const { id } = useParams();
    const [m, setM] = useState(null);
    const [error, setError] = useState(null);
    const [dialog, setDialog] = useState(null); // 'suspend' | 'reactivate' | 'reset'
    const [resetBusy, setResetBusy] = useState(false);
    const [resetResult, setResetResult] = useState(null);
    const [notice, setNotice] = useState(null);

    const load = useCallback(() => {
        adminApi
            .merchant(id)
            .then((data) => {
                setM(data);
                setError(null);
            })
            .catch((err) => setError(err.message));
    }, [id]);

    useEffect(() => {
        load();
    }, [load]);

    const changeStatus = async (reason) => {
        const data = dialog === 'suspend' ? await adminApi.suspend(id, reason) : await adminApi.reactivate(id, reason);
        setM(data);
        setNotice(dialog === 'suspend' ? 'Comercio suspendido: su equipo ya no puede entrar.' : 'Comercio reactivado.');
    };

    const resetPassword = async () => {
        setResetBusy(true);
        try {
            setResetResult(await adminApi.resetOwnerPassword(id));
            setDialog(null);
            load();
        } catch (err) {
            setError(err.message);
            setDialog(null);
        } finally {
            setResetBusy(false);
        }
    };

    if (error && !m) {
        return (
            <div className="flex flex-col gap-4">
                <BackLink />
                <Alert variant="destructive">{error}</Alert>
            </div>
        );
    }
    if (!m) {
        return (
            <div className="grid place-items-center py-24">
                <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Cargando" />
            </div>
        );
    }

    const suspended = m.status === 'suspended';
    const incidents = incidentLines(m.incidents);

    return (
        <div className="flex flex-col gap-[18px]">
            <BackLink />
            <PageHeader
                title={m.name}
                description={<span className="inline-flex flex-wrap items-center gap-2"><StatusBadge status={m.status} /> Registrado el {formatDate(m.createdAt)}</span>}
                actions={
                    <>
                        <Button variant="outline" onClick={() => setDialog('reset')} disabled={!m.owner}>
                            <KeyRound aria-hidden /> Restablecer contraseña del dueño
                        </Button>
                        {suspended ? (
                            <Button variant="navy" onClick={() => setDialog('reactivate')}>
                                <Play aria-hidden /> Reactivar
                            </Button>
                        ) : (
                            <Button variant="outline" className="text-destructive" onClick={() => setDialog('suspend')}>
                                <Pause aria-hidden /> Suspender
                            </Button>
                        )}
                    </>
                }
            />

            {notice && <Alert>{notice}</Alert>}
            {error && <Alert variant="destructive">{error}</Alert>}
            {suspended && (
                <Alert variant="destructive">
                    Suspendido el {formatDateTime(m.suspendedAt)}. Motivo: {m.suspendedReason || '—'}
                </Alert>
            )}

            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Clientes" value={m.customers} footer={`${m.walletCards} con la tarjeta en Wallet`} />
                <Stat label="Sellos en 30 días" value={m.stamps30d} footer={`${m.redemptions30d} canjes en 30 días`} />
                <Stat label="Premios listos" value={m.rewardsReady} footer="Por reclamar" />
                <Stat
                    label="Último movimiento"
                    value={m.lastActivityAt ? formatRelativeDays(m.lastActivityAt) : 'Nunca'}
                    footer={m.lastActivityAt ? formatDateTime(m.lastActivityAt) : 'Aún no da sellos'}
                />
            </div>

            <div className="grid items-start gap-3.5 lg:grid-cols-2">
                <Section title="Datos">
                    <dl className="divide-y">
                        <Row label="Dueño">{m.owner && `${m.owner.name} · ${m.owner.email}`}</Row>
                        <Row label="Celular del dueño">{m.owner?.phone}</Row>
                        <Row label="Teléfono">{m.phone}</Row>
                        <Row label="Categoría">{m.category}</Row>
                        <Row label="Dirección">{[m.address, m.city].filter(Boolean).join(', ')}</Row>
                        <Row label="Instagram">{m.instagram && `@${m.instagram}`}</Row>
                    </dl>
                </Section>

                <Section title="Programa activo">
                    {m.program ? (
                        <dl className="divide-y">
                            <Row label="Nombre">{m.program.name}</Row>
                            <Row label="Sellos">{m.program.stampsRequired} · {STAMP_MODES[m.program.stampMode] ?? m.program.stampMode}</Row>
                            <Row label="Premio">{m.program.reward}</Row>
                            <Row label="Vence en">{m.program.rewardExpiryDays ? `${m.program.rewardExpiryDays} días` : 'No vence'}</Row>
                            <Row label="Creado">{formatDate(m.program.createdAt)}</Row>
                        </dl>
                    ) : (
                        <p className="px-5 py-8 text-center text-sm text-muted-foreground">Aún no configura su programa.</p>
                    )}
                </Section>

                <Section title="Equipo">
                    <ul className="divide-y">
                        {m.team.map((u) => (
                            <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                                <span className="min-w-0">
                                    <span className="block font-medium">
                                        {u.name} <span className="text-xs font-normal text-muted-foreground">· {ROLE_LABELS[u.role] ?? u.role}</span>
                                    </span>
                                    <span className="block truncate text-xs text-muted-foreground">{u.email}</span>
                                </span>
                                <span className="flex flex-wrap gap-1.5 text-xs">
                                    {!u.isActive && <span className="rounded-full bg-muted px-2 py-0.5">Desactivado</span>}
                                    {u.isLocked && <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-destructive">Bloqueado</span>}
                                    {u.mustChangePassword && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">Contraseña temporal</span>}
                                    <span className="text-muted-foreground">
                                        {u.lastLoginAt ? `Entró ${formatRelativeDays(u.lastLoginAt)}` : 'Nunca ha entrado'}
                                    </span>
                                </span>
                            </li>
                        ))}
                    </ul>
                </Section>

                <Section title="Incidencias" actions={<WalletRetryButton merchantId={m.id} onDone={(i) => setM((prev) => ({ ...prev, incidents: { ...prev.incidents, ...i } }))} />}>
                    {incidents.length === 0 ? (
                        <p className="px-5 py-8 text-center text-sm text-muted-foreground">Sin problemas técnicos.</p>
                    ) : (
                        <div className="grid gap-3 px-5 py-4 text-sm">
                            <ul className="list-disc pl-5">
                                {incidents.map((line) => (
                                    <li key={line}>{line}</li>
                                ))}
                            </ul>
                            {m.incidents.lastErrors.length > 0 && (
                                <div>
                                    <div className="mb-1 text-xs font-semibold text-muted-foreground">Últimos errores de Wallet</div>
                                    <ul className="grid gap-1 text-xs text-muted-foreground">
                                        {m.incidents.lastErrors.map((e) => (
                                            <li key={e.cardId} className="break-words">
                                                {e.error || 'Sin detalle'}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {m.incidents.lockedUserList.length > 0 && (
                                <div className="text-xs text-muted-foreground">
                                    Bloqueadas: {m.incidents.lockedUserList.map((u) => `${u.name} (hasta ${formatDateTime(u.until)})`).join(', ')}
                                </div>
                            )}
                        </div>
                    )}
                </Section>
            </div>

            <Section title="Últimas acciones de administración" actions={<Link href="/admin/registro" className="text-[13px] font-semibold text-link hover:text-link-hover">Ver registro</Link>}>
                {m.recentActions.length === 0 ? (
                    <p className="px-5 py-8 text-center text-sm text-muted-foreground">Sin acciones sobre este comercio.</p>
                ) : (
                    <ul className="divide-y">
                        {m.recentActions.map((a) => (
                            <li key={a.id} className="px-5 py-3 text-sm">
                                <span className="font-medium">{ADMIN_ACTION_LABELS[a.action] ?? a.action}</span>
                                {a.detail?.reason && <span className="text-muted-foreground"> · {a.detail.reason}</span>}
                                <span className="block text-xs text-muted-foreground">
                                    {formatDateTime(a.createdAt)} · {a.adminName ?? 'Superadmin'}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </Section>

            <ReasonDialog
                open={dialog === 'suspend' || dialog === 'reactivate'}
                onOpenChange={(open) => !open && setDialog(null)}
                title={dialog === 'suspend' ? `Suspender ${m.name}` : `Reactivar ${m.name}`}
                description={
                    dialog === 'suspend'
                        ? 'Su equipo deja de poder entrar y sellar de inmediato. Las tarjetas de sus clientes siguen en el celular.'
                        : 'Su equipo podrá volver a entrar y sellar.'
                }
                confirmLabel={dialog === 'suspend' ? 'Suspender' : 'Reactivar'}
                onConfirm={changeStatus}
            />

            <ConfirmDialog
                open={dialog === 'reset'}
                onOpenChange={(open) => !open && setDialog(null)}
                title="Restablecer contraseña del dueño"
                description={m.owner ? `${m.owner.name} (${m.owner.email}) recibirá una contraseña temporal y deberá cambiarla al entrar. Sus sesiones abiertas se cierran.` : ''}
                confirmLabel="Restablecer"
                onConfirm={resetPassword}
                busy={resetBusy}
            />

            <Dialog open={Boolean(resetResult)} onOpenChange={(open) => !open && setResetResult(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Contraseña restablecida</DialogTitle>
                        <DialogDescription>Compártela con el dueño. No se volverá a mostrar.</DialogDescription>
                    </DialogHeader>
                    {resetResult && <TemporaryPassword name={resetResult.owner.name} email={resetResult.owner.email} password={resetResult.temporaryPassword} />}
                </DialogContent>
            </Dialog>
        </div>
    );
}

function BackLink() {
    return (
        <Link href="/admin/comercios" className="inline-flex items-center gap-1.5 text-sm font-semibold text-link hover:text-link-hover">
            <ArrowLeft className="size-4" aria-hidden /> Comercios
        </Link>
    );
}
