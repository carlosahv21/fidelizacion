import { cn } from '@/lib/utils';
import { initialsOf, readableTextOn } from '@/lib/session-context';

/** Logo del comercio o, si no tiene, sus iniciales sobre el color de marca (FID-12). */
export function MerchantAvatar({ name, logoUrl, brandColor, className }) {
    if (logoUrl) {
        return (
            // El logo viene del API (otro origen), por eso <img> y no next/image.
            // eslint-disable-next-line @next/next/no-img-element
            <img
                src={logoUrl}
                alt={`Logo de ${name}`}
                className={cn('size-[30px] shrink-0 rounded-lg bg-white object-contain p-0.5', className)}
            />
        );
    }
    const bg = brandColor || '#6A4CE0';
    return (
        <div
            className={cn('grid size-[30px] shrink-0 place-items-center rounded-lg text-xs font-bold', className)}
            style={{ backgroundColor: bg, color: readableTextOn(bg) }}
        >
            {initialsOf(name)}
        </div>
    );
}
