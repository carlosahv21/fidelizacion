'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { LogOut, Store } from 'lucide-react';
import { authApi } from '@/lib/api';
import { useSession } from '@/hooks/use-session';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FullScreenLoader } from '@/components/full-screen-loader';

const ROLE_LABELS = { owner: 'Dueño', staff: 'Empleado', superadmin: 'Superadmin' };

// Panel mínimo de FID-11: confirma la sesión. El panel real llega con las siguientes tarjetas.
export default function PanelPage() {
    const router = useRouter();
    const { status, session, error } = useSession();
    const [loggingOut, setLoggingOut] = useState(false);

    useEffect(() => {
        if (status === 'unauthenticated') router.replace('/ingresar');
    }, [status, router]);

    const logout = async () => {
        setLoggingOut(true);
        try {
            await authApi.logout();
        } finally {
            router.replace('/ingresar');
        }
    };

    if (status === 'error') {
        return (
            <main className="flex min-h-dvh items-center justify-center px-4">
                <Alert variant="destructive" className="max-w-sm">
                    {error?.message || 'No se pudo cargar tu sesión.'}
                </Alert>
            </main>
        );
    }

    if (status !== 'authenticated') return <FullScreenLoader />;

    const { user, merchant } = session;

    return (
        <div className="min-h-dvh bg-muted">
            <header className="flex items-center justify-between border-b bg-background px-4 py-3">
                <Image src="/brand/rebono-lockup.png" alt="Rebono" width={720} height={211} className="h-auto w-28" />
                <Button variant="ghost" size="sm" onClick={logout} disabled={loggingOut}>
                    <LogOut aria-hidden />
                    Cerrar sesión
                </Button>
            </header>

            <main className="mx-auto w-full max-w-2xl px-4 py-8">
                <Card>
                    <CardHeader>
                        <CardTitle className="text-2xl">Hola, {user.name}</CardTitle>
                        <CardDescription>
                            {ROLE_LABELS[user.role] ?? user.role} · {user.email}
                        </CardDescription>
                    </CardHeader>
                    {merchant && (
                        <CardContent>
                            <div className="flex items-center gap-3 rounded-lg bg-secondary px-4 py-3 text-secondary-foreground">
                                <Store className="size-5" aria-hidden />
                                <span className="font-semibold">{merchant.name}</span>
                            </div>
                        </CardContent>
                    )}
                </Card>
            </main>
        </div>
    );
}
