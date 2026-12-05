'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { ROLES, loginSchema } from '@rebono/shared';
import { authApi } from '@/lib/api';
import { useSession } from '@/hooks/use-session';
import { AuthShell } from '@/components/auth/auth-shell';
import { FormField, applyServerFieldErrors } from '@/components/auth/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FullScreenLoader } from '@/components/full-screen-loader';

/** El superadmin trabaja en /admin (FID-35); los comercios, en /panel. */
const homeFor = (session) => (session?.user?.role === ROLES.SUPERADMIN ? '/admin' : '/panel');

export default function LoginPage() {
    const router = useRouter();
    const { status, session } = useSession();
    const [serverError, setServerError] = useState(null);

    const {
        register,
        handleSubmit,
        setError,
        formState: { errors, isSubmitting },
    } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

    // Con sesión activa no tiene sentido mostrar el login.
    useEffect(() => {
        if (status === 'authenticated') router.replace(homeFor(session));
    }, [status, session, router]);

    const onSubmit = async (values) => {
        setServerError(null);
        try {
            const session = await authApi.login(values);
            router.replace(session?.user?.mustChangePassword ? '/cambiar-contrasena' : homeFor(session));
        } catch (err) {
            if (!applyServerFieldErrors(err, setError)) setServerError(err.message);
        }
    };

    if (status === 'loading' || status === 'authenticated') return <FullScreenLoader />;

    return (
        <AuthShell
            title="Ingresa a tu cuenta"
            description="Administra las tarjetas de fidelización de tu negocio."
            footer={
                <>
                    ¿Aún no tienes cuenta?{' '}
                    <Link href="/registro" className="font-semibold text-link hover:text-link-hover hover:underline">
                        Registra tu negocio
                    </Link>
                </>
            }
        >
            <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
                {serverError && <Alert variant="destructive">{serverError}</Alert>}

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
                    autoComplete="current-password"
                    register={register}
                    error={errors.password?.message}
                />

                <Button type="submit" size="lg" disabled={isSubmitting} className="mt-2 w-full">
                    {isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
                    Ingresar
                </Button>
            </form>
        </AuthShell>
    );
}
