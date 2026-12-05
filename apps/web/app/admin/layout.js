'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Menu, ShieldX } from 'lucide-react';
import { ROLES } from '@rebono/shared';
import { authApi } from '@/lib/api';
import { useSession } from '@/hooks/use-session';
import { SessionContext } from '@/lib/session-context';
import { AdminSidebar } from '@/components/admin/admin-sidebar';
import { MobileNav } from '@/components/panel/mobile-nav';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FullScreenLoader } from '@/components/full-screen-loader';

// Layout del panel de superadministrador (FID-35). Dueños y empleados ven "No autorizado".
export default function AdminLayout({ children }) {
    const router = useRouter();
    const { status, session, error, refresh } = useSession();
    const [menuOpen, setMenuOpen] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);
    const closeMenu = useCallback(() => setMenuOpen(false), []);

    const mustChangePassword = Boolean(session?.user?.mustChangePassword);

    useEffect(() => {
        if (status === 'unauthenticated') router.replace('/ingresar');
        if (status === 'authenticated' && mustChangePassword) router.replace('/cambiar-contrasena');
    }, [status, mustChangePassword, router]);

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

    if (status !== 'authenticated' || mustChangePassword) return <FullScreenLoader />;

    if (session.user.role !== ROLES.SUPERADMIN) {
        return (
            <main className="flex min-h-dvh items-center justify-center px-4">
                <div className="flex max-w-sm flex-col items-center gap-3 text-center">
                    <ShieldX className="size-10 text-destructive" aria-hidden />
                    <h1 className="font-display text-2xl font-extrabold">No autorizado</h1>
                    <p className="text-sm text-muted-foreground">Esta sección es solo para la administración de Rebono.</p>
                    <Button asChild variant="navy">
                        <Link href="/panel">Ir a mi panel</Link>
                    </Button>
                </div>
            </main>
        );
    }

    const sidebarProps = { user: session.user, onLogout: logout, loggingOut };

    return (
        <SessionContext.Provider value={{ ...session, refreshSession: refresh }}>
            <div className="min-h-dvh md:flex">
                <aside className="hidden w-[236px] shrink-0 md:block">
                    <div className="sticky top-0 h-dvh">
                        <AdminSidebar {...sidebarProps} />
                    </div>
                </aside>

                <header className="sticky top-0 z-30 flex items-center gap-3 bg-navy px-4 py-3 md:hidden">
                    <button
                        type="button"
                        onClick={() => setMenuOpen(true)}
                        aria-label="Abrir menú"
                        aria-expanded={menuOpen}
                        className="grid size-10 place-items-center rounded-xl text-white hover:bg-white/5"
                    >
                        <Menu className="size-5" aria-hidden />
                    </button>
                    <Image src="/brand/rebono-mark.png" alt="" width={176} height={160} className="h-auto w-8" />
                    <span className="font-display text-lg font-extrabold text-white">Rebono</span>
                    <span className="ml-auto rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white">Admin</span>
                </header>

                <MobileNav open={menuOpen} onClose={closeMenu}>
                    <AdminSidebar {...sidebarProps} onNavigate={closeMenu} />
                </MobileNav>

                <main className="min-w-0 flex-1 px-4 py-6 md:px-[30px] md:py-[26px]">{children}</main>
            </div>
        </SessionContext.Provider>
    );
}
