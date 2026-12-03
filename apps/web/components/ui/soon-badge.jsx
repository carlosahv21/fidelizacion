import { cn } from '@/lib/utils';

/** Chip "Pronto" para secciones y acciones que llegan en tarjetas futuras. */
function SoonBadge({ className, tone = 'navy', ...props }) {
    return (
        <span
            className={cn(
                'inline-flex shrink-0 items-center rounded-full px-[7px] py-0.5 text-[10px] font-semibold leading-tight',
                tone === 'navy' ? 'bg-soon text-soon-foreground' : 'bg-muted text-muted-foreground',
                className
            )}
            {...props}
        >
            Pronto
        </span>
    );
}

export { SoonBadge };
