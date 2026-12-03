'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { registerSchema, PASSWORD_MIN } from '@rebono/shared';
import { authApi } from '@/lib/api';
import { useSession } from '@/hooks/use-session';
import { AuthShell } from '@/components/auth/auth-shell';
import { FormField, applyServerFieldErrors } from '@/components/auth/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FullScreenLoader } from '@/components/full-screen-loader';

export default function RegisterPage() {
    const router = useRouter();
    const { status } = useSession();
    const [serverError, setServerError] = useState(null);

    const {
        register,
        handleSubmit,
        setError,
        formState: { errors, isSubmitting },
    } = useForm({
        resolver: zodResolver(registerSchema),
        defaultValues: { businessName: '', ownerName: '', email: '', password: '' },
    });

    useEffect(() => {
        if (status === 'authenticated') router.replace('/panel');
    }, [status, router]);

    const onSubmit = async (values) => {
        setServerError(null);
        try {
            await authApi.register(values);
            router.replace('/panel');
        } catch (err) {
            if (err.code === 'EMAIL_TAKEN') {
                setError('email', { type: 'server', message: err.message });
            } else if (!applyServerFieldErrors(err, setError)) {
                setServerError(err.message);
            }
        }
    };

    if (status === 'loading' || status === 'authenticated') return <FullScreenLoader />;

    return (
        <AuthShell
            title="Registra tu negocio"
            description="Crea tus tarjetas de sellos digitales en minutos."
            footer={
                <>
                    ¿Ya tienes cuenta?{' '}
                    <Link href="/ingresar" className="font-semibold text-link hover:text-link-hover hover:underline">
                        Ingresa
                    </Link>
                </>
            }
        >
            <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
                {serverError && <Alert variant="destructive">{serverError}</Alert>}

                <FormField
                    id="businessName"
                    label="Nombre del negocio"
                    autoComplete="organization"
                    placeholder="Ej: Café La Esquina"
                    register={register}
                    error={errors.businessName?.message}
                />
                <FormField
                    id="ownerName"
                    label="Tu nombre"
                    autoComplete="name"
                    register={register}
                    error={errors.ownerName?.message}
                />
                <FormField
                    id="email"
                    label="Correo"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="tu@correo.com"
                    register={register}
                    error={errors.email?.message}
                />
                <FormField
                    id="password"
                    label="Contraseña"
                    type="password"
                    autoComplete="new-password"
                    placeholder={`Mínimo ${PASSWORD_MIN} caracteres`}
                    register={register}
                    error={errors.password?.message}
                />

                <Button type="submit" size="lg" disabled={isSubmitting} className="mt-2 w-full">
                    {isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
                    Crear cuenta
                </Button>
            </form>
        </AuthShell>
    );
}
