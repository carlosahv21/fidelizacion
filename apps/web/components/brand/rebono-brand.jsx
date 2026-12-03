import Image from 'next/image';
import { cn } from '@/lib/utils';

/** Icono de Rebono + nombre + eslogan, para fondos navy (barra lateral, panel de acceso). */
export function RebonoBrand({ className, size = 'md' }) {
    const big = size === 'lg';
    return (
        <div className={cn('flex items-center gap-2.5', className)}>
            <Image
                src="/brand/rebono-mark.png"
                alt=""
                width={176}
                height={160}
                priority
                className={cn('h-auto', big ? 'w-14' : 'w-10')}
            />
            <div className="flex flex-col">
                <span className={cn('font-display leading-none font-extrabold text-white', big ? 'text-3xl' : 'text-[21px]')}>
                    Rebono
                </span>
                <span className={cn('mt-[3px] text-navy-subtle', big ? 'text-sm' : 'text-[11px]')}>Volver tiene premio</span>
            </div>
        </div>
    );
}
