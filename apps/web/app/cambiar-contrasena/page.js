'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/hooks/use-session';
import { AuthShell } from '@/components/auth/auth-shell';
import { ChangePasswordForm } from '@/components/account/change-password-form';
import { FullScreenLoader } from '@/components/full-screen-loader';

// Cambio obligatorio de la contraseña temporal (FID-13). Sin esto el panel no abre.
export default function ForcedPasswordChangePage() {
    const router = useRouter();
    const { status, session } = useSession();

    useEffect(() => {
        if (status === 'unauthenticated' || status === 'error') router.replace('/ingresar');
        if (status === 'authenticated' && !session.user.mustChangePassword) router.replace('/panel');
    }, [status, session, router]);

    if (status !== 'authenticated' || !session.user.mustChangePassword) return <FullScreenLoader />;

    return (
        <AuthShell
            title={`Hola, ${session.user.name.split(' ')[0]}`}
            description="Antes de empezar, cambia la contraseña temporal que te dieron por una tuya."
        >
            <ChangePasswordForm
                currentLabel="Contraseña temporal"
                submitLabel="Guardar y entrar"
                onChanged={() => router.replace('/panel')}
            />
        </AuthShell>
    );
}
