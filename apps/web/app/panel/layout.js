'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Menu } from 'lucide-react';
import { ROLES } from '@rebono/shared';
import { authApi } from '@/lib/api';
import { useSession } from '@/hooks/use-session';
import { SessionContext } from '@/lib/session-context';
import { Sidebar } from '@/components/panel/sidebar';
import { MobileNav } from '@/components/panel/mobile-nav';
import { Alert } from '@/components/ui/alert';
import { FullScreenLoader } from '@/components/full-screen-loader';
import { NotificationsProvider } from '@/components/notifications/notifications-context';
import { NotificationBell } from '@/components/notifications/notification-bell';

// Layout de todo el panel: protege las rutas y pone la barra lateral (mockup 1a).
export default function PanelLayout({ children }) {
    const router = useRouter();
    const { status, session, error, refresh } = useSession();
    const [menuOpen, setMenuOpen] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);
    const closeMenu = useCallback(() => setMenuOpen(false), []);

    const mustChangePassword = Boolean(session?.user?.mustChangePassword);
    // FID-35: el superadmin no tiene comercio; su lugar es /admin.
    const isSuperadmin = session?.user?.role === ROLES.SUPERADMIN;

    useEffect(() => {
        if (status === 'unauthenticated') router.replace('/ingresar');
        // Contraseña temporal: primero hay que cambiarla (FID-13).
        if (status === 'authenticated' && mustChangePassword) router.replace('/cambiar-contrasena');
        else if (status === 'authenticated' && isSuperadmin) router.replace('/admin');
    }, [status, mustChangePassword, isSuperadmin, router]);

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

    if (status !== 'authenticated' || mustChangePassword || isSuperadmin) return <FullScreenLoader />;

    const sidebarProps = { session, onLogout: logout, loggingOut };

    return (
        <SessionContext.Provider value={{ ...session, refreshSession: refresh }}>
            <NotificationsProvider>
                <div className="min-h-dvh md:flex">
                    <aside className="hidden w-[236px] shrink-0 md:block">
                        <div className="sticky top-0 h-dvh">
                            <Sidebar {...sidebarProps} showBell />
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
                        <NotificationBell className="ml-auto" />
                    </header>

                    <MobileNav open={menuOpen} onClose={closeMenu}>
                        <Sidebar {...sidebarProps} onNavigate={closeMenu} />
                    </MobileNav>

                    <main className="min-w-0 flex-1 px-4 py-6 md:px-[30px] md:py-[26px]">{children}</main>
                </div>
            </NotificationsProvider>
        </SessionContext.Provider>
    );
}
