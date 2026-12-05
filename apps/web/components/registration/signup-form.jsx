'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { consentLabel, customerSignupSchema } from '@rebono/shared';
import { publicApi } from '@/lib/api';
import { FormField, applyServerFieldErrors } from '@/components/auth/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

/** Formulario de registro del cliente (FID-18). onDone(result) recibe { firstName } o { alreadyRegistered: true }. */
export function SignupForm({ code, merchant, onDone }) {
    const [serverError, setServerError] = useState(null);
    const {
        register,
        handleSubmit,
        setError,
        formState: { errors, isSubmitting },
    } = useForm({
        resolver: zodResolver(customerSignupSchema),
        defaultValues: { name: '', phone: '', birthDate: '', consent: false },
    });

    const onSubmit = async (values) => {
        setServerError(null);
        try {
            onDone(await publicApi.register(code, values));
        } catch (err) {
            if (err.code === 'ALREADY_REGISTERED') return onDone({ alreadyRegistered: true });
            if (!applyServerFieldErrors(err, setError)) setServerError(err.message);
        }
    };

    const today = new Date().toISOString().slice(0, 10);

    return (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 rounded-2xl border bg-card px-5 py-5">
            <div>
                <h2 className="font-display text-xl font-extrabold">Crea tu tarjeta</h2>
                <p className="mt-1 text-sm text-muted-foreground">Gratis y sin descargar apps.</p>
            </div>

            {serverError && <Alert variant="destructive">{serverError}</Alert>}

            <FormField id="name" label="Tu nombre" autoComplete="name" placeholder="Ej: Ana Pérez" register={register} error={errors.name?.message} />
            <FormField
                id="phone"
                label="Tu celular"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="300 123 4567"
                register={register}
                error={errors.phone?.message}
            />
            <FormField
                id="birthDate"
                label="Tu cumpleaños (opcional)"
                type="date"
                max={today}
                autoComplete="bday"
                register={register}
                error={errors.birthDate?.message}
            />

            <div className="grid gap-1.5">
                <label className="flex items-start gap-3 text-sm leading-snug">
                    <input
                        type="checkbox"
                        className="mt-0.5 size-5 shrink-0 accent-[#6A4CE0]"
                        aria-invalid={Boolean(errors.consent)}
                        {...register('consent')}
                    />
                    <span>
                        {consentLabel(merchant.name)}{' '}
                        <Link href={`/r/${code}/privacidad`} target="_blank" className="font-semibold text-link underline underline-offset-2">
                            Ver política
                        </Link>
                    </span>
                </label>
                {errors.consent && <p className="text-sm text-destructive">{errors.consent.message}</p>}
            </div>

            <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
                {isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
                Quiero mi tarjeta
            </Button>
            {/* FID-26: los sellos del cartón los pasa el negocio, viendo la tarjeta. */}
            <p className="text-center text-xs text-muted-foreground">¿Tienes tarjeta de cartón? Muéstrala en la caja y te pasamos tus sellos.</p>
        </form>
    );
}
