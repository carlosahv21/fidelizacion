'use client';

import { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Panel deslizante para el menú en el celular. Se cierra con la X, tocando fuera o con Escape. */
export function MobileNav({ open, onClose, children }) {
    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => e.key === 'Escape' && onClose();
        document.addEventListener('keydown', onKey);
        const { overflow } = document.body.style;
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = overflow;
        };
    }, [open, onClose]);

    return (
        <div className={cn('fixed inset-0 z-40 md:hidden', !open && 'pointer-events-none')} aria-hidden={!open}>
            <div
                className={cn('absolute inset-0 bg-navy/50 transition-opacity', open ? 'opacity-100' : 'opacity-0')}
                onClick={onClose}
            />
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Menú"
                className={cn(
                    'absolute inset-y-0 left-0 w-[264px] max-w-[85vw] shadow-2xl transition-transform duration-200',
                    open ? 'translate-x-0' : '-translate-x-full'
                )}
            >
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Cerrar menú"
                    className="absolute top-5 right-3 z-10 grid size-9 place-items-center rounded-xl text-navy-muted hover:bg-white/5 hover:text-white"
                >
                    <X className="size-5" aria-hidden />
                </button>
                {children}
            </div>
        </div>
    );
}
