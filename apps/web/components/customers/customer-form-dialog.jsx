'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Loader2, MessageCircle, RotateCcw } from 'lucide-react';
import { customerCreateSchema, customerUpdateSchema, formatColombianMobile } from '@rebono/shared';
import { customersApi } from '@/lib/api';
import { FormField, applyServerFieldErrors } from '@/components/auth/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useCardShare } from './use-card-share';

const today = () => new Date().toISOString().slice(0, 10);

/** Cliente recién creado: ofrece enviarle la tarjeta de una vez. */
function Created({ customer, merchantName, onClose }) {
    const share = useCardShare(customer, merchantName);
    return (
        <div className="grid gap-4">
            <div className="flex items-center gap-3 rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm text-success">
                <Check className="size-5 shrink-0" aria-hidden />
                <span>
                    <strong>{customer.name}</strong> quedó registrado con su tarjeta en 0 sellos.
                </span>
            </div>
            {share.error && <Alert variant="destructive">{share.error}</Alert>}
            {customer.card && (
                <Button type="button" onClick={share.sendWhatsapp} disabled={Boolean(share.busy)}>
                    {share.busy === 'whatsapp' ? <Loader2 className="animate-spin" aria-hidden /> : <MessageCircle aria-hidden />}
                    Enviar tarjeta por WhatsApp
                </Button>
            )}
            <Button type="button" variant="outline" onClick={onClose}>
                Listo
            </Button>
        </div>
    );
}

/**
 * Crear (customer = null) o editar un cliente (FID-28).
 * onSaved(customer) se llama al guardar; onRestored(customer) si el dueño restaura uno de la papelera.
 */
export function CustomerFormDialog({ open, onOpenChange, customer, merchantName, isOwner, onSaved, onRestored }) {
    const editing = Boolean(customer);
    const [serverError, setServerError] = useState(null);
    const [inTrash, setInTrash] = useState(null); // { customerId } si el celular es de uno en la papelera
    const [restoring, setRestoring] = useState(false);
    const [created, setCreated] = useState(null);

    const {
        register,
        handleSubmit,
        setError,
        reset,
        formState: { errors, isSubmitting },
    } = useForm({
        resolver: zodResolver(editing ? customerUpdateSchema : customerCreateSchema),
        values: editing
            ? { name: customer.name, phone: formatColombianMobile(customer.phone), birthDate: customer.birthDate || '' }
            : { name: '', phone: '', birthDate: '', consent: false },
    });

    const close = () => {
        onOpenChange(false);
        setTimeout(() => {
            setServerError(null);
            setInTrash(null);
            setCreated(null);
            reset();
        }, 200);
    };

    const onSubmit = async (values) => {
        setServerError(null);
        setInTrash(null);
        try {
            if (editing) {
                const { customer: saved } = await customersApi.update(customer.id, values);
                onSaved(saved);
                close();
            } else {
                const saved = await customersApi.create(values);
                onSaved(saved);
                setCreated(saved);
            }
        } catch (err) {
            if (err.code === 'PHONE_IN_TRASH') {
                setInTrash({ customerId: err.data?.customerId });
                return;
            }
            if (err.code === 'PHONE_TAKEN') {
                setError('phone', { type: 'server', message: err.message });
                return;
            }
            if (!applyServerFieldErrors(err, setError)) setServerError(err.message);
        }
    };

    const restore = async () => {
        setRestoring(true);
        try {
            const { customer: restored } = await customersApi.restore(inTrash.customerId);
            onRestored?.(restored);
            close();
        } catch (err) {
            setServerError(err.message);
        } finally {
            setRestoring(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{created ? 'Cliente creado' : editing ? 'Editar cliente' : 'Nuevo cliente'}</DialogTitle>
                    {!created && (
                        <DialogDescription>
                            {editing ? 'Corrige sus datos. Sus sellos no cambian.' : 'Se crea con su tarjeta en el programa activo.'}
                        </DialogDescription>
                    )}
                </DialogHeader>

                {created ? (
                    <Created customer={created} merchantName={merchantName} onClose={close} />
                ) : (
                    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
                        {serverError && <Alert variant="destructive">{serverError}</Alert>}
                        {inTrash && (
                            <Alert className="grid gap-3">
                                <span>Este celular es de un cliente que está en la papelera.</span>
                                {isOwner ? (
                                    <Button type="button" variant="outline" size="sm" onClick={restore} disabled={restoring} className="justify-self-start">
                                        {restoring ? <Loader2 className="animate-spin" aria-hidden /> : <RotateCcw aria-hidden />}
                                        Restaurar ese cliente
                                    </Button>
                                ) : (
                                    <span className="text-muted-foreground">Pídele al dueño que lo restaure desde la Papelera.</span>
                                )}
                            </Alert>
                        )}

                        <FormField id="name" label="Nombre" autoComplete="off" register={register} error={errors.name?.message} />
                        <FormField
                            id="phone"
                            label="Celular"
                            type="tel"
                            inputMode="tel"
                            placeholder="300 123 4567"
                            autoComplete="off"
                            register={register}
                            error={errors.phone?.message}
                        />
                        <FormField id="birthDate" label="Cumpleaños (opcional)" type="date" max={today()} register={register} error={errors.birthDate?.message} />

                        {!editing && (
                            <div className="grid gap-1.5">
                                <label className="flex items-start gap-3 text-sm leading-snug">
                                    <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[#6A4CE0]" {...register('consent')} />
                                    <span>
                                        El cliente autorizó el tratamiento de sus datos para su tarjeta de fidelización. Queda registrado quién lo confirmó.
                                    </span>
                                </label>
                                {errors.consent && <p className="text-sm text-destructive">{errors.consent.message}</p>}
                            </div>
                        )}

                        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                            <Button type="button" variant="outline" onClick={close} disabled={isSubmitting}>
                                Cancelar
                            </Button>
                            <Button type="submit" disabled={isSubmitting}>
                                {isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
                                {editing ? 'Guardar cambios' : 'Crear cliente'}
                            </Button>
                        </div>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}
