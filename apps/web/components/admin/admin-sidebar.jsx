'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AlertTriangle, BarChart3, ClipboardList, LogOut, Megaphone, Store } from 'lucide-react';
import { cn } from '@/lib/utils';
import { initialsOf } from '@/lib/session-context';
import { RebonoBrand } from '@/components/brand/rebono-brand';

const NAV = [
    { label: 'Inicio', icon: BarChart3, href: '/admin' },
    { label: 'Comercios', icon: Store, href: '/admin/comercios' },
    { label: 'Incidencias', icon: AlertTriangle, href: '/admin/incidencias' },
    { label: 'Avisos', icon: Megaphone, href: '/admin/avisos' },
    { label: 'Registro', icon: ClipboardList, href: '/admin/registro' },
];

const isActive = (href, pathname) => (href === '/admin' ? pathname === '/admin' : pathname.startsWith(href));

/** Barra lateral del panel de superadministrador (FID-35). */
export function AdminSidebar({ user, onLogout, loggingOut, onNavigate }) {
    const pathname = usePathname();
    return (
        <div className="flex h-full flex-col gap-1 overflow-y-auto bg-navy px-3.5 py-[22px] text-navy-muted">
            <RebonoBrand className="px-2 pb-[18px]" />
            <div className="mb-3.5 rounded-xl border border-navy-border px-3 py-2.5">
                <div className="text-[13.5px] font-semibold text-white">Administración</div>
                <div className="text-[11px] text-navy-subtle">Todos los comercios</div>
            </div>

            <nav aria-label="Secciones de administración" className="flex flex-col gap-1">
                {NAV.map(({ label, icon: Icon, href }) => {
                    const active = isActive(href, pathname);
                    return (
                        <Link
                            key={href}
                            href={href}
                            onClick={onNavigate}
                            aria-current={active ? 'page' : undefined}
                            className={cn(
                                'flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm',
                                active ? 'bg-primary font-semibold text-navy' : 'text-navy-muted hover:bg-white/5 hover:text-white'
                            )}
                        >
                            <Icon className="size-[18px] shrink-0" aria-hidden />
                            <span className="truncate">{label}</span>
                        </Link>
                    );
                })}
            </nav>

            <div className="mt-auto border-t border-navy-border pt-4">
                <div className="flex items-center gap-2.5 px-2 py-1.5">
                    <div className="grid size-8 shrink-0 place-items-center rounded-full bg-navy-border text-xs font-bold text-white">
                        {initialsOf(user.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-semibold text-white">{user.name}</div>
                        <div className="text-[11px] text-navy-subtle">Superadmin</div>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onLogout}
                    disabled={loggingOut}
                    className="mt-3 flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm text-navy-muted transition-colors hover:bg-white/5 hover:text-white disabled:opacity-50"
                >
                    <LogOut className="size-[18px]" aria-hidden />
                    Cerrar sesión
                </button>
            </div>
        </div>
    );
}
