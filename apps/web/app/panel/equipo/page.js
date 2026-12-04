'use client';

import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Loader2, Phone, Power, UserPlus } from 'lucide-react';
import { ROLES, formatColombianMobile, memberCreateSchema } from '@rebono/shared';
import { teamApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { ROLE_LABELS, initialsOf, usePanelSession } from '@/lib/session-context';
import { FormField, applyServerFieldErrors } from '@/components/auth/form-field';
import { TemporaryPassword } from '@/components/panel/temporary-password';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';

const dateFormat = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const lastLogin = (m) => (m.lastLoginAt ? dateFormat.format(new Date(m.lastLoginAt)) : 'Nunca');

function StatusBadge({ member }) {
    if (!member.isActive) return <span className="whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">Desactivado</span>;
    if (member.mustChangePassword)
        return <span className="whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Pendiente de ingreso</span>;
    return <span className="whitespace-nowrap rounded-full bg-success/10 px-2 py-0.5 text-xs font-semibold text-success">Activo</span>;
}

function AddMemberDialog({ open, onOpenChange, onAdded }) {
    const [result, setResult] = useState(null);
    const [serverError, setServerError] = useState(null);
    const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm({
        resolver: zodResolver(memberCreateSchema),
        defaultValues: { name: '', email: '', role: 'staff', phone: '' },
    });

    const close = (next) => {
        onOpenChange(next);
        if (!next) {
            setResult(null);
            setServerError(null);
            reset();
        }
    };

    const onSubmit = async (values) => {
        setServerError(null);
        try {
            const data = await teamApi.add(values);
            setResult(data);
            onAdded();
        } catch (err) {
            if (err.code === 'EMAIL_TAKEN') setError('email', { type: 'server', message: err.message });
            else if (!applyServerFieldErrors(err, setError)) setServerError(err.message);
        }
    };

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{result ? 'Miembro agregado' : 'Agregar empleado'}</DialogTitle>
                    <DialogDescription>
                        {result ? 'Guarda esta contraseña ahora.' : 'Rebono genera una contraseña temporal para su primer ingreso.'}
                    </DialogDescription>
                </DialogHeader>

                {result ? (
                    <>
                        <TemporaryPassword name={result.member.name} email={result.member.email} password={result.temporaryPassword} />
                        <Button type="button" variant="outline" onClick={() => close(false)}>
                            Listo
                        </Button>
                    </>
                ) : (
                    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
                        {serverError && <Alert variant="destructive">{serverError}</Alert>}
                        <FormField id="name" label="Nombre" autoComplete="off" register={register} error={errors.name?.message} />
                        <FormField
                            id="email"
                            label="Correo"
                            type="email"
                            inputMode="email"
                            autoComplete="off"
                            register={register}
                            error={errors.email?.message}
                        />
                        <FormField
                            id="phone"
                            label="Celular (opcional)"
                            type="tel"
                            inputMode="tel"
                            autoComplete="off"
                            register={register}
                            error={errors.phone?.message}
                        />
                        <p className="-mt-2 text-xs text-muted-foreground">Si también es cliente, así evitamos que se selle su propia tarjeta.</p>
                        <div className="grid gap-2">
                            <Label htmlFor="role">Rol</Label>
                            <Select id="role" {...register('role')}>
                                <option value="staff">Empleado · escanea, sella y redime</option>
                                <option value="owner">Dueño · acceso total</option>
                            </Select>
                        </div>
                        <Button type="submit" disabled={isSubmitting} className="mt-1">
                            {isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
                            Agregar
                        </Button>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}

/** Celular del miembro (FID-25): para detectar cuando alguien se sella su propia tarjeta. */
function PhoneDialog({ member, onOpenChange, onSaved }) {
    const [value, setValue] = useState('');
    const [error, setError] = useState(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (member) {
            setValue(formatColombianMobile(member.phone ?? ''));
            setError(null);
        }
    }, [member]);

    const save = async (e) => {
        e.preventDefault();
        setSaving(true);
        setError(null);
        try {
            await teamApi.update(member.id, { phone: value.trim() || null });
            onSaved(member, value.trim());
        } catch (err) {
            setError(err.fields?.phone ?? err.message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={Boolean(member)} onOpenChange={(open) => !saving && onOpenChange(open)}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Celular de {member?.name}</DialogTitle>
                    <DialogDescription>
                        Si esta persona también es cliente, no podrá sellar ni canjear su propia tarjeta. Si es dueño, sí puede, pero queda marcado.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={save} noValidate className="grid gap-4">
                    {error && <Alert variant="destructive">{String(error)}</Alert>}
                    <div className="grid gap-2">
                        <Label htmlFor="member-phone">Celular</Label>
                        <Input id="member-phone" type="tel" inputMode="tel" placeholder="300 123 4567" value={value} onChange={(e) => setValue(e.target.value)} />
                        <p className="text-xs text-muted-foreground">Déjalo vacío para quitarlo.</p>
                    </div>
                    <Button type="submit" disabled={saving}>
                        {saving && <Loader2 className="animate-spin" aria-hidden />}
                        Guardar
                    </Button>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function MemberActions({ member, busy, onRoleChange, onToggleActive, onResetPassword, onEditPhone }) {
    const phoneButton = (
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onEditPhone(member)}>
            <Phone aria-hidden />
            Celular
        </Button>
    );
    if (member.isYou) {
        return (
            <div className="flex flex-wrap items-center gap-2">
                {phoneButton}
                <span className="text-xs text-muted-foreground">Tu nombre y contraseña, en Mi cuenta</span>
            </div>
        );
    }
    return (
        <div className="flex flex-wrap items-center gap-2">
            <Select
                aria-label={`Rol de ${member.name}`}
                value={member.role}
                disabled={busy || !member.isActive}
                onChange={(e) => onRoleChange(member, e.target.value)}
                className="h-9 w-[132px] rounded-lg py-1 text-sm md:text-sm"
            >
                <option value="staff">Empleado</option>
                <option value="owner">Dueño</option>
            </Select>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onToggleActive(member)}>
                <Power aria-hidden />
                {member.isActive ? 'Desactivar' : 'Reactivar'}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={busy || !member.isActive} onClick={() => onResetPassword(member)}>
                <KeyRound aria-hidden />
                Nueva contraseña
            </Button>
            {phoneButton}
        </div>
    );
}

// Equipo del comercio (FID-13). Solo el dueño entra aquí.
export default function TeamPage() {
    const { user } = usePanelSession();
    const isOwner = user.role === ROLES.OWNER;

    const [members, setMembers] = useState(null);
    const [error, setError] = useState(null);
    const [notice, setNotice] = useState(null);
    const [busyId, setBusyId] = useState(null);
    const [addOpen, setAddOpen] = useState(false);
    const [resetResult, setResetResult] = useState(null);
    const [phoneMember, setPhoneMember] = useState(null);

    const load = useCallback(() => teamApi.list().then(setMembers).catch((err) => setError(err.message)), []);

    useEffect(() => {
        if (isOwner) load();
    }, [isOwner, load]);

    const run = async (member, action, successText) => {
        setNotice(null);
        setBusyId(member.id);
        try {
            const result = await action();
            await load();
            if (successText) setNotice({ type: 'success', text: successText });
            return result;
        } catch (err) {
            setNotice({ type: 'error', text: err.message });
            return null;
        } finally {
            setBusyId(null);
        }
    };

    const onRoleChange = (member, role) =>
        run(member, () => teamApi.update(member.id, { role }), `${member.name} ahora es ${ROLE_LABELS[role].toLowerCase()}.`);

    const onToggleActive = (member) => {
        const verb = member.isActive ? 'desactivar' : 'reactivar';
        if (!window.confirm(`¿Seguro que quieres ${verb} a ${member.name}?`)) return;
        run(
            member,
            () => teamApi.update(member.id, { isActive: !member.isActive }),
            member.isActive ? `${member.name} fue desactivado y su sesión se cerró.` : `${member.name} fue reactivado.`
        );
    };

    const onResetPassword = async (member) => {
        if (!window.confirm(`¿Generar una nueva contraseña temporal para ${member.name}? La actual dejará de funcionar.`)) return;
        const result = await run(member, () => teamApi.resetPassword(member.id));
        if (result) setResetResult(result);
    };

    const onPhoneSaved = async (member, value) => {
        setPhoneMember(null);
        await load();
        setNotice({ type: 'success', text: value ? `Guardamos el celular de ${member.name}.` : `Quitamos el celular de ${member.name}.` });
    };

    if (!isOwner) return <Alert className="max-w-lg">Solo el dueño del comercio puede gestionar el equipo.</Alert>;
    if (error) return <Alert variant="destructive" className="max-w-lg">{error}</Alert>;

    return (
        <div className="flex flex-col gap-[18px]">
            <div className="flex flex-wrap items-end gap-4">
                <div className="flex-1">
                    <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Equipo</h1>
                    <p className="mt-1.5 text-sm text-muted-foreground">Las personas que atienden tu negocio con Rebono.</p>
                </div>
                <Button type="button" onClick={() => setAddOpen(true)}>
                    <UserPlus aria-hidden />
                    Agregar empleado
                </Button>
            </div>

            {notice && (
                <Alert
                    variant={notice.type === 'error' ? 'destructive' : 'default'}
                    className={cn(notice.type === 'success' && 'border-success/30 bg-success/5 text-success')}
                >
                    {notice.text}
                </Alert>
            )}

            {!members ? (
                <div className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="size-5 animate-spin text-accent" aria-hidden /> Cargando equipo…
                </div>
            ) : (
                <>
                    {/* Escritorio: tabla */}
                    <div className="hidden overflow-hidden rounded-2xl border bg-card md:block">
                        <table className="w-full text-sm">
                            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                                <tr>
                                    <th className="px-5 py-3 font-semibold">Persona</th>
                                    <th className="px-3 py-3 font-semibold">Estado</th>
                                    <th className="px-3 py-3 font-semibold">Último ingreso</th>
                                    <th className="px-5 py-3 font-semibold">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {members.map((m) => (
                                    <tr key={m.id} className={cn('border-t', !m.isActive && 'text-muted-foreground')}>
                                        <td className="px-5 py-3">
                                            <div className="flex items-center gap-3">
                                                <div className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-bold">
                                                    {initialsOf(m.name)}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="font-semibold">
                                                        {m.name} {m.isYou && <span className="text-xs font-normal text-muted-foreground">(tú)</span>}
                                                    </div>
                                                    <div className="truncate text-xs text-muted-foreground">
                                                        {m.email} · {ROLE_LABELS[m.role]}
                                                        {m.phone && ` · ${formatColombianMobile(m.phone)}`}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-3 py-3"><StatusBadge member={m} /></td>
                                        <td className="px-3 py-3 text-muted-foreground">{lastLogin(m)}</td>
                                        <td className="px-5 py-3">
                                            <MemberActions
                                                member={m}
                                                busy={busyId === m.id}
                                                onRoleChange={onRoleChange}
                                                onToggleActive={onToggleActive}
                                                onResetPassword={onResetPassword}
                                                onEditPhone={setPhoneMember}
                                            />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Celular: tarjetas */}
                    <div className="grid gap-3 md:hidden">
                        {members.map((m) => (
                            <div key={m.id} className={cn('grid gap-3 rounded-2xl border bg-card p-4', !m.isActive && 'opacity-70')}>
                                <div className="flex items-start gap-3">
                                    <div className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-xs font-bold">
                                        {initialsOf(m.name)}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="font-semibold">
                                            {m.name} {m.isYou && <span className="text-xs font-normal text-muted-foreground">(tú)</span>}
                                        </div>
                                        <div className="truncate text-xs text-muted-foreground">
                                            {m.email}
                                            {m.phone && ` · ${formatColombianMobile(m.phone)}`}
                                        </div>
                                        <div className="mt-1 text-xs text-muted-foreground">
                                            {ROLE_LABELS[m.role]} · Último ingreso: {lastLogin(m)}
                                        </div>
                                    </div>
                                    <StatusBadge member={m} />
                                </div>
                                <MemberActions
                                    member={m}
                                    busy={busyId === m.id}
                                    onRoleChange={onRoleChange}
                                    onToggleActive={onToggleActive}
                                    onResetPassword={onResetPassword}
                                    onEditPhone={setPhoneMember}
                                />
                            </div>
                        ))}
                    </div>
                </>
            )}

            <AddMemberDialog open={addOpen} onOpenChange={setAddOpen} onAdded={load} />
            <PhoneDialog member={phoneMember} onOpenChange={(open) => !open && setPhoneMember(null)} onSaved={onPhoneSaved} />

            <Dialog open={Boolean(resetResult)} onOpenChange={(open) => !open && setResetResult(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Nueva contraseña temporal</DialogTitle>
                        <DialogDescription>La anterior ya no funciona y sus sesiones abiertas se cerraron.</DialogDescription>
                    </DialogHeader>
                    {resetResult && (
                        <TemporaryPassword
                            name={resetResult.member.name}
                            email={resetResult.member.email}
                            password={resetResult.temporaryPassword}
                        />
                    )}
                    <Button type="button" variant="outline" onClick={() => setResetResult(null)}>
                        Listo
                    </Button>
                </DialogContent>
            </Dialog>
        </div>
    );
}
