import { cn } from '@/lib/utils';

// Mismo estilo que Input. text-base en móvil evita el zoom de iOS al enfocar.
function Textarea({ className, ...props }) {
    return (
        <textarea
            data-slot="textarea"
            className={cn(
                'flex min-h-24 w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-base text-foreground transition-[color,box-shadow] outline-none placeholder:text-muted-foreground/70 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
                'focus-visible:border-accent focus-visible:ring-[3px] focus-visible:ring-accent/20',
                'aria-invalid:border-destructive aria-invalid:ring-destructive/15',
                className
            )}
            {...props}
        />
    );
}

export { Textarea };
