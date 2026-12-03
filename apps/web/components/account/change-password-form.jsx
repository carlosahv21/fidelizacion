'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2 } from 'lucide-react';
import { PASSWORD_MIN, changePasswordSchema } from '@rebono/shared';
import { accountApi } from '@/lib/api';
import { FormField, applyServerFieldErrors } from '@/components/auth/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

// Agrega "confirmar" solo en la web; el API recibe currentPassword y newPassword.
const formSchema = changePasswordSchema.and(z.object({ confirmPassword: z.string() })).refine(
    (v) => v.newPassword === v.confirmPassword,
    { error: 'Las contraseñas no coinciden', path: ['confirmPassword'] }
);

/** Formulario de cambio de contraseña propia (Mi cuenta y cambio obligatorio). */
export function ChangePasswordForm({ currentLabel = 'Contraseña actual', submitLabel = 'Cambiar contraseña', onChanged }) {
    const [serverError, setServerError] = useState(null);
    const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm({
        resolver: zodResolver(formSchema),
        defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
    });

    const onSubmit = async ({ currentPassword, newPassword }) => {
        setServerError(null);
        try {
            const session = await accountApi.changePassword({ currentPassword, newPassword });
            reset();
            await onChanged?.(session);
        } catch (err) {
            if (!applyServerFieldErrors(err, setError)) setServerError(err.message);
        }
    };

    return (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
            {serverError && <Alert variant="destructive">{serverError}</Alert>}
            <FormField
                id="currentPassword"
                label={currentLabel}
                type="password"
                autoComplete="current-password"
                register={register}
                error={errors.currentPassword?.message}
            />
            <FormField
                id="newPassword"
                label="Nueva contraseña"
                type="password"
                autoComplete="new-password"
                placeholder={`Mínimo ${PASSWORD_MIN} caracteres`}
                register={register}
                error={errors.newPassword?.message}
            />
            <FormField
                id="confirmPassword"
                label="Confirma la nueva contraseña"
                type="password"
                autoComplete="new-password"
                register={register}
                error={errors.confirmPassword?.message}
            />
            <Button type="submit" disabled={isSubmitting} className="mt-1">
                {isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
                {submitLabel}
            </Button>
        </form>
    );
}
