'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { adminCreateMerchantSchema } from '@rebono/shared';
import { adminApi } from '@/lib/api';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormField, applyServerFieldErrors } from '@/components/auth/form-field';
import { TemporaryPassword } from '@/components/panel/temporary-password';

const EMPTY = { businessName: '', ownerName: '', email: '' };

/** Alta manual de un comercio con su dueño (FID-35). Muestra la contraseña temporal una vez. */
export function CreateMerchantDialog({ open, onOpenChange, onCreated }) {
    const [result, setResult] = useState(null);
    const [serverError, setServerError] = useState(null);
    const {
        register,
        handleSubmit,
        setError,
        reset,
        formState: { errors, isSubmitting },
    } = useForm({ resolver: zodResolver(adminCreateMerchantSchema), defaultValues: EMPTY });

    const close = (next) => {
        if (isSubmitting) return;
        onOpenChange(next);
        if (!next) {
            setResult(null);
            setServerError(null);
            reset(EMPTY);
        }
    };

    const onSubmit = async (values) => {
        setServerError(null);
        try {
            const data = await adminApi.createMerchant(values);
            setResult(data);
            onCreated?.(data);
        } catch (err) {
            if (!applyServerFieldErrors(err, setError)) setServerError(err.message);
        }
    };

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent>
                {result ? (
                    <>
                        <DialogHeader>
                            <DialogTitle>{result.merchant.name} quedó creado</DialogTitle>
                            <DialogDescription>Al entrar, el dueño configura su programa como en cualquier registro.</DialogDescription>
                        </DialogHeader>
                        <TemporaryPassword name={result.owner.name} email={result.owner.email} password={result.temporaryPassword} />
                        <Button asChild variant="outline">
                            <Link href={`/admin/comercios/${result.merchant.id}`}>Ver el comercio</Link>
                        </Button>
                    </>
                ) : (
                    <>
                        <DialogHeader>
                            <DialogTitle>Crear comercio</DialogTitle>
                            <DialogDescription>Rebono genera una contraseña temporal para el dueño.</DialogDescription>
                        </DialogHeader>
                        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
                            {serverError && <Alert variant="destructive">{serverError}</Alert>}
                            <FormField id="businessName" label="Nombre del negocio" register={register} error={errors.businessName?.message} autoComplete="off" />
                            <FormField id="ownerName" label="Nombre del dueño" register={register} error={errors.ownerName?.message} autoComplete="off" />
                            <FormField id="email" label="Correo del dueño" type="email" register={register} error={errors.email?.message} autoComplete="off" />
                            <Button type="submit" variant="navy" disabled={isSubmitting}>
                                {isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
                                Crear comercio
                            </Button>
                        </form>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
