'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { accountProfileSchema, formatColombianMobile } from '@rebono/shared';
import { accountApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { ROLE_LABELS, usePanelSession } from '@/lib/session-context';
import { ChangePasswordForm } from '@/components/account/change-password-form';
import { FormField, applyServerFieldErrors } from '@/components/auth/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

// "Mi cuenta" (FID-13): nombre y contraseña del usuario que está en sesión.
export default function AccountPage() {
    const { user, refreshSession } = usePanelSession();
    const [notice, setNotice] = useState(null);

    const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting, isDirty } } = useForm({
        resolver: zodResolver(accountProfileSchema),
        defaultValues: { name: user.name },
    });

    const onSaveName = async (values) => {
        setNotice(null);
        try {
            const session = await accountApi.updateProfile(values);
            reset({ name: session.user.name });
            await refreshSession();
            setNotice({ type: 'success', text: 'Nombre actualizado.' });
        } catch (err) {
            if (!applyServerFieldErrors(err, setError)) setNotice({ type: 'error', text: err.message });
        }
    };

    const onPasswordChanged = async () => {
        await refreshSession();
        setNotice({ type: 'success', text: 'Contraseña actualizada. Se cerraron tus otras sesiones abiertas.' });
    };

    return (
        <div className="flex max-w-3xl flex-col gap-[18px]">
            <div>
                <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Mi cuenta</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                    {user.email} · {ROLE_LABELS[user.role] ?? user.role}
                    {' · '}
                    {user.phone ? `Celular ${formatColombianMobile(user.phone)}` : 'Sin celular registrado'}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">El celular lo registra el dueño en Equipo; sirve para que nadie se selle su propia tarjeta.</p>
            </div>

            {notice && (
                <Alert
                    variant={notice.type === 'error' ? 'destructive' : 'default'}
                    className={cn(notice.type === 'success' && 'border-success/30 bg-success/5 text-success')}
                >
                    {notice.text}
                </Alert>
            )}

            <div className="grid items-start gap-3.5 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Tu nombre</CardTitle>
                        <CardDescription>Así te ve tu equipo y queda en el historial de sellos.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleSubmit(onSaveName)} noValidate className="grid gap-4">
                            <FormField id="name" label="Nombre" autoComplete="name" register={register} error={errors.name?.message} />
                            <Button type="submit" disabled={isSubmitting || !isDirty}>
                                {isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
                                Guardar nombre
                            </Button>
                        </form>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Contraseña</CardTitle>
                        <CardDescription>Al cambiarla se cierran tus otras sesiones abiertas.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <ChangePasswordForm onChanged={onPasswordChanged} />
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
