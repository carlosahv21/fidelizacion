'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Send, Trash2 } from 'lucide-react';
import { noticeSchema } from '@rebono/shared';
import { adminApi } from '@/lib/api';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { applyServerFieldErrors } from '@/components/auth/form-field';
import { PageHeader, Section, formatDateTime } from '@/components/admin/admin-ui';

const EMPTY = { title: '', body: '', link: '', merchantId: '', audience: 'all' };

function Field({ id, label, error, hint, children }) {
    return (
        <div className="grid gap-2">
            <Label htmlFor={id}>{label}</Label>
            {children}
            {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
            {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
    );
}

/** Todos los comercios, para elegir uno como destino. */
function useAllMerchants() {
    const [list, setList] = useState([]);
    useEffect(() => {
        adminApi
            .merchants({ pageSize: 100 })
            .then((d) => setList(d.items))
            .catch(() => setList([]));
    }, []);
    return list;
}

// Avisos de Rebono (FID-35): llegan a la campana de los comercios (FID-48).
export default function AdminNoticesPage() {
    const merchants = useAllMerchants();
    const [notices, setNotices] = useState(null);
    const [error, setError] = useState(null);
    const [sent, setSent] = useState(null);
    const [toDelete, setToDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const {
        register,
        handleSubmit,
        setError: setFieldError,
        reset,
        formState: { errors, isSubmitting },
    } = useForm({ resolver: zodResolver(noticeSchema), defaultValues: EMPTY });

    useEffect(() => {
        adminApi.notices().then(setNotices).catch((err) => setError(err.message));
    }, []);

    const onSubmit = async (values) => {
        setError(null);
        setSent(null);
        try {
            setNotices(await adminApi.createNotice(values));
            setSent('Aviso enviado. Aparece en la campana en máximo un minuto.');
            reset(EMPTY);
        } catch (err) {
            if (!applyServerFieldErrors(err, setFieldError)) setError(err.message);
        }
    };

    const remove = async () => {
        setDeleting(true);
        try {
            setNotices(await adminApi.deleteNotice(toDelete.id));
            setToDelete(null);
        } catch (err) {
            setError(err.message);
            setToDelete(null);
        } finally {
            setDeleting(false);
        }
    };

    return (
        <div className="flex flex-col gap-[18px]">
            <PageHeader title="Avisos de Rebono" description="Mensajes que llegan a la campana de notificaciones de los comercios." />

            {error && <Alert variant="destructive">{error}</Alert>}
            {sent && <Alert>{sent}</Alert>}

            <div className="grid items-start gap-3.5 lg:grid-cols-[minmax(0,420px)_1fr]">
                <Section title="Nuevo aviso">
                    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 px-5 py-4" noValidate>
                        <Field id="title" label="Título" error={errors.title?.message}>
                            <Input id="title" maxLength={160} aria-invalid={Boolean(errors.title)} {...register('title')} />
                        </Field>
                        <Field id="body" label="Texto (opcional)" error={errors.body?.message}>
                            <Textarea id="body" rows={3} maxLength={500} {...register('body')} />
                        </Field>
                        <Field id="link" label="Enlace (opcional)" error={errors.link?.message} hint="https://… o una ruta del panel, como /panel/programas">
                            <Input id="link" maxLength={300} placeholder="/panel/..." {...register('link')} />
                        </Field>
                        <Field id="merchantId" label="Para" error={errors.merchantId?.message}>
                            <Select id="merchantId" {...register('merchantId')}>
                                <option value="">Todos los comercios</option>
                                {merchants.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field id="audience" label="Quién lo ve" error={errors.audience?.message}>
                            <Select id="audience" {...register('audience')}>
                                <option value="all">Todo el equipo</option>
                                <option value="owner">Solo el dueño</option>
                            </Select>
                        </Field>
                        <Button type="submit" variant="navy" disabled={isSubmitting}>
                            {isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
                            Enviar aviso
                        </Button>
                    </form>
                </Section>

                <Section title="Enviados">
                    {notices === null ? (
                        <div className="grid place-items-center py-14">
                            <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Cargando" />
                        </div>
                    ) : notices.length === 0 ? (
                        <p className="px-5 py-14 text-center text-sm text-muted-foreground">Aún no has enviado avisos.</p>
                    ) : (
                        <ul className="divide-y">
                            {notices.map((n) => (
                                <li key={n.id} className="flex items-start justify-between gap-3 px-5 py-3">
                                    <div className="min-w-0 text-sm">
                                        <div className="font-semibold">{n.title}</div>
                                        {n.body && <div className="mt-0.5 text-muted-foreground">{n.body}</div>}
                                        {n.link && <div className="mt-0.5 truncate text-xs text-link">{n.link}</div>}
                                        <div className="mt-1 text-xs text-muted-foreground">
                                            {n.merchant ? n.merchant.name : 'Todos los comercios'} · {n.audience === 'owner' ? 'Solo el dueño' : 'Todo el equipo'} ·{' '}
                                            {formatDateTime(n.createdAt)} · leído por {n.reads}
                                        </div>
                                    </div>
                                    <Button variant="ghost" size="icon" aria-label={`Borrar "${n.title}"`} onClick={() => setToDelete(n)}>
                                        <Trash2 aria-hidden />
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    )}
                </Section>
            </div>

            <ConfirmDialog
                open={Boolean(toDelete)}
                onOpenChange={(open) => !open && setToDelete(null)}
                title="Borrar aviso"
                description={toDelete ? `"${toDelete.title}" desaparece de la campana de los comercios.` : ''}
                confirmLabel="Borrar"
                onConfirm={remove}
                busy={deleting}
            />
        </div>
    );
}
